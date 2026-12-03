// pnpm models:build [--force]
// Rebuilds every model whose source or build config changed, always from the
// original source, then rewrites the lock file and the generated registry.
import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { cloneDocument, dedup, draco, metalRough, prune, simplify, textureCompress, weld } from '@gltf-transform/functions'
import draco3d from 'draco3dgltf'
import { MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

import {
  arOutputPath, ENVS_OUT_DIR, LOCK_FILE, MAX_TEXTURE_SIZE, MODELS_OUT_DIR, REGISTRY_FILE, countTrianglesFromJson, envConfigHash, isLfsPointer,
  loadAssets, maxTrianglesFor, modelConfigHash, prettyJson, readGlbJson, renderRegistry, sha256,
} from './lib.mjs'
import { decodeHdr, encodeHdr, softenHighlights } from './hdr.mjs'
import { splitParts } from './parts.mjs'
import { toArSpace } from './ar.mjs'

const SIMPLIFY_ERRORS = [0.002, 0.005, 0.01]

async function createIO() {
  await MeshoptSimplifier.ready
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule(),
  })
}

async function fillRect(texture, [left, top, right, bottom], hex) {
  const { data, info } = await sharp(Buffer.from(texture.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const [x0, x1] = [Math.round(left * info.width), Math.round(right * info.width)]
  const [y0, y1] = [Math.round(top * info.height), Math.round(bottom * info.height)]
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) rgb.forEach((v, c) => { data[(y * info.width + x) * 4 + c] = v })
  }
  const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer()
  texture.setImage(new Uint8Array(png)).setMimeType('image/png')
}

async function applyTextureFixes(doc, manifest) {
  for (const fix of manifest.textureFixes ?? []) {
    const materials = doc.getRoot().listMaterials().filter((m) => m.getName().toLowerCase().includes(fix.material.toLowerCase()))
    const textures = [...new Set(materials.map((m) => m.getBaseColorTexture()).filter(Boolean))]
    if (!textures.length) throw new Error(`${manifest.id}: textureFixes material "${fix.material}" has no base colour texture`)
    for (const texture of textures) await fillRect(texture, fix.rect, fix.color)
  }
}

// Some exporters write COLOR_0 as all zeros. It carries nothing, yet it multiplies every
// colour to black, so a painted panel could never be recoloured
function dropBlackVertexColors(doc) {
  const v = []
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const colors = prim.getAttribute('COLOR_0')
      if (!colors) continue
      let isBlack = true
      for (let i = 0; i < colors.getCount() && isBlack; i++) {
        colors.getElement(i, v)
        isBlack = v[0] === 0 && v[1] === 0 && v[2] === 0
      }
      if (isBlack) prim.setAttribute('COLOR_0', null)
    }
  }
}

async function optimizeModel(io, sourcePath, outPath, manifest) {
  const maxTriangles = maxTrianglesFor(manifest)
  const doc = await io.read(sourcePath)
  // three.js dropped KHR_materials_pbrSpecularGlossiness; convert such sources to metal/rough
  // (a no-op for every other model)
  await doc.transform(metalRough())
  dropBlackVertexColors(doc)
  await applyTextureFixes(doc, manifest)
  splitParts(doc, manifest)
  await doc.transform(dedup(), prune(), weld())
  // One pass at a tight error often stops short of the target, so allow a little
  // more geometric error per pass and stop as soon as the model fits
  const triangles = async () => countTrianglesFromJson(readGlbJson(Buffer.from(await io.writeBinary(doc))))
  let tris = await triangles()
  for (const error of SIMPLIFY_ERRORS) {
    if (tris <= maxTriangles) break
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: (maxTriangles * 0.95) / tris, error }))
    tris = await triangles()
  }
  await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [MAX_TEXTURE_SIZE, MAX_TEXTURE_SIZE] }))
  // The AR copy forks here, before Draco: compressing the decoded output a second time
  // merges more vertices and drops triangles
  const ar = manifest.studio ? await writeAr(io, cloneDocument(doc), manifest) : {}
  await doc.transform(draco())
  await io.write(outPath, doc)
  return ar
}

async function writeAr(io, doc, manifest) {
  toArSpace(doc, manifest.studio)
  await doc.transform(draco())
  const arPath = arOutputPath(manifest.id)
  await io.write(arPath, doc)
  const buf = await readFile(arPath)
  return { arOutputHash: sha256(buf), arBytes: buf.length }
}

const isArFresh = async (manifest, prev) => !manifest.studio
  || (existsSync(arOutputPath(manifest.id)) && sha256(await readFile(arOutputPath(manifest.id))) === prev.arOutputHash)

function describe(buf) {
  const json = readGlbJson(buf)
  return { bytes: buf.length, triangles: countTrianglesFromJson(json), textures: (json.images ?? []).length }
}

async function buildModels(models, lock, force) {
  const io = await createIO()
  const next = {}
  for (const { manifest, source } of models) {
    const sourceBuf = await readFile(source)
    if (isLfsPointer(sourceBuf)) throw new Error(`${manifest.id}: source.glb is an LFS pointer, run "git lfs pull" first`)
    const outPath = path.join(MODELS_OUT_DIR, `${manifest.id}.glb`)
    const entry = { sourceHash: sha256(sourceBuf), configHash: modelConfigHash(manifest) }
    const prev = lock[manifest.id]
    const isFresh = prev && prev.sourceHash === entry.sourceHash && prev.configHash === entry.configHash
      && existsSync(outPath) && sha256(await readFile(outPath)) === prev.outputHash && await isArFresh(manifest, prev)
    if (isFresh && !force) {
      next[manifest.id] = prev
      console.log(`fresh  ${manifest.id}`)
      continue
    }
    const ar = await optimizeModel(io, source, outPath, manifest)
    const outBuf = await readFile(outPath)
    next[manifest.id] = { ...entry, outputHash: sha256(outBuf), ...describe(outBuf), ...ar }
    const kb = (n) => `${Math.round(n / 1024)}KB`
    console.log(`built  ${manifest.id}: ${kb(sourceBuf.length)} -> ${kb(outBuf.length)}, ${next[manifest.id].triangles} tris`)
  }
  return next
}

async function buildEnvironments(environments) {
  const next = {}
  for (const { manifest, source } of environments) {
    const buf = await readFile(source)
    if (isLfsPointer(buf)) throw new Error(`${manifest.id}: source.hdr is an LFS pointer, run "git lfs pull" first`)
    const out = manifest.softenAbove ? encodeHdr(softenHighlights(decodeHdr(buf), manifest.softenAbove)) : buf
    await writeFile(path.join(ENVS_OUT_DIR, `${manifest.id}.hdr`), out)
    next[manifest.id] = { sourceHash: sha256(buf), configHash: envConfigHash(manifest), outputHash: sha256(out), bytes: out.length }
    console.log(`built  ${manifest.id}`)
  }
  return next
}

// Anything in the output folders that no manifest produces is stale
async function removeOrphans(dir, ext, ids) {
  for (const name of await readdir(dir)) {
    const full = path.join(dir, name)
    if (name.endsWith(ext) && !ids.has(path.basename(name, ext))) {
      await rm(full)
      console.log(`removed stale ${path.relative(process.cwd(), full)}`)
    }
  }
}

async function main() {
  const force = process.argv.includes('--force')
  const assets = await loadAssets()
  const errors = [...assets.models, ...assets.environments].flatMap((a) => a.errors)
  if (errors.length) {
    errors.forEach((e) => console.error(`error  ${e}`))
    process.exit(1)
  }
  await mkdir(MODELS_OUT_DIR, { recursive: true })
  await mkdir(ENVS_OUT_DIR, { recursive: true })
  await mkdir(path.dirname(REGISTRY_FILE), { recursive: true })

  const lock = existsSync(LOCK_FILE) ? JSON.parse(await readFile(LOCK_FILE, 'utf8')) : { models: {}, environments: {} }
  const models = await buildModels(assets.models, lock.models ?? {}, force)
  const environments = await buildEnvironments(assets.environments)
  const outputs = Object.entries(models).flatMap(([id, e]) => (e.arOutputHash ? [id, `${id}.ar`] : [id]))
  await removeOrphans(MODELS_OUT_DIR, '.glb', new Set(outputs))
  await removeOrphans(ENVS_OUT_DIR, '.hdr', new Set(Object.keys(environments)))

  await writeFile(LOCK_FILE, prettyJson({ models, environments }))
  await writeFile(REGISTRY_FILE, renderRegistry(assets, { models, environments }))
  console.log(`\n${Object.keys(models).length} models, ${Object.keys(environments).length} environments. Lock and registry updated.`)
}

await main()
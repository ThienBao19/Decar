// pnpm models:check — runs in CI without LFS sources. Fails when build output
// doesn't match the manifests and lock file, so every published model is
// reproducible from assets/ and nothing is edited by hand.
import { existsSync } from 'node:fs'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'

import {
  arOutputPath, ENVS_OUT_DIR, LOCK_FILE, MAX_BYTES, MODELS_OUT_DIR, REGISTRY_FILE, envConfigHash, isLfsPointer, loadAssets, maxTrianglesFor,
  modelConfigHash, readGlbJson, renderRegistry, sha256,
} from './lib.mjs'
import { CORNERS, axesFor, cornerOf, keyMatches } from './parts.mjs'

// Realism floor for studio models; see "Realism checklist" in docs/models.md
const MIN_STUDIO_TRIANGLES = 50_000
const MIN_STUDIO_MATERIALS = 8
// Wheel diameter / wheelbase: about 0.2 to 0.3 on road cars; outside this the proportions are off
const WHEEL_TO_WHEELBASE = [0.15, 0.4]

function checkStudioNames(manifest, materialNames, errors) {
  const studio = manifest.studio
  if (!studio) return
  const keys = [
    ...Object.keys(studio.materials ?? {}),
    ...(studio.paint?.materials ?? []),
    // Light keys are not listed: the build splits lights by the source's material names,
    // before dedup() may merge identical light materials, and checkGlassAndLights already
    // proves they matched by finding light_head_* and light_tail_* at the right corners
    ...(studio.builder?.rims ?? []),
    ...(studio.builder?.livery ?? []),
  ]
  for (const key of new Set(keys)) {
    if (!materialNames.some((n) => keyMatches(n, key))) {
      errors.push(`${manifest.id}: studio key "${key}" matches no material in the model`)
    }
  }
}

// glass, light_head_L/R at the front, light_tail_L/R at the rear, each on its own side
function checkGlassAndLights(manifest, byName, roots, mid, axes, errors) {
  const id = manifest.id
  const lights = manifest.studio.lights ?? {}
  const expected = [
    ...(manifest.parts.glass?.length ? [['glass', null]] : []),
    ...(lights.head?.length ? [['light_head_L', 'FL'], ['light_head_R', 'FR']] : []),
    ...(lights.tail?.length ? [['light_tail_L', 'RL'], ['light_tail_R', 'RR']] : []),
  ]
  for (const [name, corner] of expected) {
    const found = byName.get(name)
    if (!found) {
      errors.push(`${id}: parts contract: node ${name} is missing`)
      continue
    }
    if (!roots.has(found.index) || found.node.rotation || found.node.matrix || found.node.scale) {
      errors.push(`${id}: parts contract: ${name} must be a scene root node with translation only`)
    } else if (corner && cornerOf(found.node.translation, mid, axes) !== corner) {
      errors.push(`${id}: parts contract: ${name} is not at the ${corner} corner (check studio.lights or studio.forward)`)
    }
  }
}

// Wheel and brake nodes must exist at the right corners, sit at the scene root with
// their origin at the wheel centre and no rotation, and have plausible proportions
function checkParts(manifest, json, errors) {
  if (!manifest.parts) return
  const id = manifest.id
  const roots = new Set(json.scenes?.[json.scene ?? 0]?.nodes ?? [])
  const byName = new Map(json.nodes.map((n, i) => [n.name, { node: n, index: i }]))
  const kinds = manifest.parts.brakes ? ['wheel', 'brake'] : ['wheel']
  for (const kind of kinds) {
    for (const c of CORNERS) {
      const found = byName.get(`${kind}_${c}`)
      if (!found) errors.push(`${id}: parts contract: node ${kind}_${c} is missing`)
      else if (!roots.has(found.index) || found.node.rotation || found.node.matrix || found.node.scale) {
        errors.push(`${id}: parts contract: ${kind}_${c} must be a scene root node with translation only`)
      }
    }
  }
  const wheels = CORNERS.map((c) => byName.get(`wheel_${c}`)?.node)
  if (wheels.some((n) => !n?.translation)) return
  const centers = wheels.map((n) => n.translation)
  const mid = [0, 1, 2].map((k) => centers.reduce((s, p) => s + p[k], 0) / 4)
  const axes = axesFor(manifest.studio.forward)
  CORNERS.forEach((c, i) => {
    if (cornerOf(centers[i], mid, axes) !== c) errors.push(`${id}: parts contract: wheel_${c} is not at the ${c} corner (check studio.forward)`)
  })
  checkGlassAndLights(manifest, byName, roots, mid, axes, errors)
  const wheelbase = Math.hypot(...[0, 1, 2].map((k) => centers[0][k] - centers[2][k]))
  // The widest primitive is the tyre: primitive order is not stable (a Blender round trip reorders them)
  const extents = json.meshes[wheels[0].mesh].primitives.map(({ attributes }) => {
    const pos = json.accessors[attributes.POSITION]
    return Math.max(...pos.max.map((v, k) => v - pos.min[k]))
  })
  const diameter = Math.max(...extents)
  const ratio = diameter / wheelbase
  if (ratio < WHEEL_TO_WHEELBASE[0] || ratio > WHEEL_TO_WHEELBASE[1]) {
    errors.push(`${id}: wheel diameter is ${ratio.toFixed(2)} x wheelbase, expected ${WHEEL_TO_WHEELBASE.join('..')}`)
  }
}

// Studio models ship a real-size copy for AR, built from the same output
async function checkAr(manifest, entry, errors) {
  if (!manifest.studio) return
  const id = manifest.id
  const arPath = arOutputPath(id)
  if (!existsSync(arPath)) return errors.push(`${id}: missing AR copy ${id}.ar.glb, run pnpm models:build`)
  const buf = await readFile(arPath)
  if (sha256(buf) !== entry.arOutputHash) errors.push(`${id}: ${id}.ar.glb differs from the lock, run pnpm models:build`)
  if (buf.length > MAX_BYTES) errors.push(`${id}: ${id}.ar.glb is ${Math.round(buf.length / 1024)}KB, over ${MAX_BYTES / 1024}KB`)
}

// Automated half of the realism checklist; the visual half is the snapshot review
function checkRealism(manifest, json, entry, errors) {
  const studio = manifest.studio
  if (!studio) return
  const id = manifest.id
  if (entry.triangles < MIN_STUDIO_TRIANGLES) errors.push(`${id}: ${entry.triangles} triangles is below the studio floor of ${MIN_STUDIO_TRIANGLES}`)
  const materials = json.materials ?? []
  if (materials.length < MIN_STUDIO_MATERIALS) errors.push(`${id}: ${materials.length} materials, a studio car needs at least ${MIN_STUDIO_MATERIALS}`)
  const hasGlass = materials.some((m) => m.alphaMode === 'BLEND')
    || Object.values(studio.materials ?? {}).some((o) => o.opacity !== undefined && o.opacity < 1)
  if (!hasGlass) errors.push(`${id}: no see-through glass (a BLEND material or a studio override with opacity < 1)`)
  if (!studio.paint?.presets?.length) errors.push(`${id}: studio.paint needs at least one factory colour`)
  if (!studio.lights?.head?.length || !studio.lights?.tail?.length) errors.push(`${id}: studio.lights needs head and tail materials`)
}

async function checkModel({ manifest, source }, entry, errors, warnings) {
  const id = manifest.id
  const outPath = path.join(MODELS_OUT_DIR, `${id}.glb`)
  if (!entry) return errors.push(`${id}: not in models.lock.json, run pnpm models:build`)
  if (!existsSync(outPath)) return errors.push(`${id}: missing output ${id}.glb, run pnpm models:build`)

  const out = await readFile(outPath)
  if (sha256(out) !== entry.outputHash) errors.push(`${id}: output differs from the lock (edited by hand?), run pnpm models:build`)
  if (entry.configHash !== modelConfigHash(manifest)) errors.push(`${id}: build config changed, run pnpm models:build`)
  if (existsSync(source)) {
    const src = await readFile(source)
    if (!isLfsPointer(src) && sha256(src) !== entry.sourceHash) errors.push(`${id}: source.glb changed, run pnpm models:build`)
  } else {
    errors.push(`${id}: assets/models/${id}/source.glb is missing`)
  }

  const json = readGlbJson(out)
  const external = (json.images ?? []).filter((img) => img.uri && !img.uri.startsWith('data:'))
  if (external.length) errors.push(`${id}: references external textures`)
  if (out.length > MAX_BYTES) errors.push(`${id}: ${Math.round(out.length / 1024)}KB exceeds ${MAX_BYTES / 1024}KB`)
  if (entry.triangles > maxTrianglesFor(manifest)) errors.push(`${id}: ${entry.triangles} triangles exceeds ${maxTrianglesFor(manifest)}`)
  checkStudioNames(manifest, (json.materials ?? []).map((m) => m.name ?? ''), errors)
  checkParts(manifest, json, errors)
  await checkAr(manifest, entry, errors)
  checkRealism(manifest, json, entry, errors)
}

async function checkOrphans(dir, ext, ids, errors) {
  if (!existsSync(dir)) return
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const isKnown = entry.isFile() && entry.name.endsWith(ext) && ids.has(path.basename(entry.name, ext))
    if (!isKnown) errors.push(`${path.basename(dir)}/${entry.name}: not produced by the pipeline; add assets/ sources instead`)
  }
}

async function main() {
  const assets = await loadAssets()
  const errors = [...assets.models, ...assets.environments].flatMap((a) => a.errors)
  const warnings = []
  const lock = existsSync(LOCK_FILE) ? JSON.parse(await readFile(LOCK_FILE, 'utf8')) : { models: {}, environments: {} }

  for (const model of assets.models) await checkModel(model, lock.models?.[model.manifest.id], errors, warnings)
  for (const { manifest } of assets.environments) {
    const entry = lock.environments?.[manifest.id]
    const outPath = path.join(ENVS_OUT_DIR, `${manifest.id}.hdr`)
    if (!entry || !existsSync(outPath) || sha256(await readFile(outPath)) !== entry.outputHash) {
      errors.push(`${manifest.id}: environment output missing or stale, run pnpm models:build`)
    } else if (entry.configHash !== envConfigHash(manifest)) {
      errors.push(`${manifest.id}: environment config changed, run pnpm models:build`)
    }
  }
  const outputs = assets.models.flatMap(({ manifest: m }) => (m.studio ? [m.id, `${m.id}.ar`] : [m.id]))
  await checkOrphans(MODELS_OUT_DIR, '.glb', new Set(outputs), errors)
  await checkOrphans(ENVS_OUT_DIR, '.hdr', new Set(assets.environments.map((e) => e.manifest.id)), errors)

  const registry = existsSync(REGISTRY_FILE) ? await readFile(REGISTRY_FILE, 'utf8') : ''
  // Git on Windows may check text out with CRLF
  let expected = null
  try {
    expected = renderRegistry(assets, lock)
  } catch (err) {
    errors.push(err.message)
  }
  if (expected !== null && registry.replaceAll(String.fromCharCode(13), '') !== expected) {
    errors.push('apps/web/src/generated/model-registry.json is stale, run pnpm models:build')
  }

  warnings.forEach((w) => console.warn(`warn   ${w}`))
  errors.forEach((e) => console.error(`error  ${e}`))
  console.log(`${assets.models.length} models, ${assets.environments.length} environments, ${errors.length} errors, ${warnings.length} warnings`)
  if (errors.length) process.exitCode = 1
}

await main()
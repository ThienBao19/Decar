// Geometry signature of a GLB: one line per mesh node (name, transform, material, vertex and
// triangle counts, bounds). Blender's GLB export is not byte-deterministic, so regenerated models
// are compared by signature instead of by bytes.
//
//   node scripts/models/glb-signature.mjs <a.glb> <b.glb>    exits 1 when they differ
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const JSON_CHUNK_OFFSET = 20
const DIGITS = 4

function readGltf(file) {
  const bytes = readFileSync(file)
  const length = bytes.readUInt32LE(12)
  return JSON.parse(bytes.subarray(JSON_CHUNK_OFFSET, JSON_CHUNK_OFFSET + length).toString('utf8'))
}

const fixed = (values) => values.map((v) => v.toFixed(DIGITS)).join(',')

export function glbSignature(file) {
  const gltf = readGltf(file)
  return gltf.nodes
    .filter((node) => node.mesh !== undefined)
    .map((node) => {
      const prims = gltf.meshes[node.mesh].primitives.map((p) => {
        const pos = gltf.accessors[p.attributes.POSITION]
        const tris = Math.floor(gltf.accessors[p.indices].count / 3)
        return [gltf.materials[p.material].name, pos.count, tris, fixed(pos.min), fixed(pos.max)].join(':')
      })
      const name = node.name.replace(/\.\d+$/, '')
      return [name, fixed(node.translation ?? [0, 0, 0]), fixed(node.rotation ?? [0, 0, 0, 1]), prims.join('|')].join(' ')
    })
    .sort()
}

export function compareGlb(a, b) {
  const sa = glbSignature(a)
  const sb = glbSignature(b)
  const seen = new Set(sa)
  return { nodesA: sa.length, nodesB: sb.length, differences: sb.filter((line) => !seen.has(line)).length }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [a, b] = process.argv.slice(2)
  const r = compareGlb(a, b)
  process.stdout.write(`nodes ${r.nodesA} ${r.nodesB} differences ${r.differences}\n`)
  process.exitCode = r.differences === 0 && r.nodesA === r.nodesB ? 0 : 1
}

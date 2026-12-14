// pnpm car:new <spec.json> [--dry-run] [--no-snapshot]
//
// Builds a new Decar original from a short spec, end to end:
//   1. validate the spec against its body style's base design
//   2. derive the full design (generator/derive.mjs) -> assets/models/<id>/design.json
//   3. generate the body in Blender (generator/car.py) -> assets/models/<id>/source.glb
//   4. write model.json from the base car's studio setup
//   5. models:build and models:check (registry, web + AR copies, parts contract)
//   6. QA: size against the spec, triangle and file budgets
//   7. snapshots + a contact sheet when the web app is running (SNAPSHOT_BASE_URL)
// A report goes to artifacts/new-car/<id>.json. Blender: BLENDER_PATH or the default install.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'

import { NodeIO, getBounds } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'

import { baseModelId, carManifest, originalContent, qaReport } from './car-pipeline.mjs'
import { deriveDesign, loadBaseDesign, validateSpec } from './generator/derive.mjs'
import { MODELS_OUT_DIR, MODELS_SRC_DIR, REPO_ROOT, prettyJson } from './lib.mjs'

const DEFAULT_BLENDER = {
  win32: 'C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe',
  darwin: '/Applications/Blender.app/Contents/MacOS/Blender',
  linux: 'blender',
}
const GENERATOR = path.join(REPO_ROOT, 'scripts', 'models', 'generator', 'car.py')
const REPORT_DIR = path.join(REPO_ROOT, 'artifacts', 'new-car')
// Originals page copy of generated cars, read by apps/web/src/lib/originals.ts
const ORIGINALS_FILE = path.join(REPO_ROOT, 'apps', 'web', 'src', 'data', 'generated-originals.json')
const SNAPSHOT_DIR = path.join(REPO_ROOT, 'artifacts', 'model-snapshots')
const SHEET_VIEWS = ['front34', 'side', 'rear34', 'interior']
const TILE = { width: 640, height: 400 }

const log = (msg) => process.stdout.write(`${msg}\n`)
const run = (cmd, args, env = {}) =>
  execFileSync(cmd, args, { cwd: REPO_ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } }).toString()

async function readSpec(file) {
  const spec = JSON.parse(await readFile(file, 'utf8'))
  const base = spec.style ? await loadBaseDesign(spec.style).catch(() => null) : null
  const errors = validateSpec(spec, base)
  if (errors.length) throw new Error(`Spec ${file} is not valid:\n  - ${errors.join('\n  - ')}`)
  return { spec, base }
}

function generate(designFile, outFile) {
  const blender = process.env.BLENDER_PATH ?? DEFAULT_BLENDER[process.platform] ?? 'blender'
  const out = run(blender, ['--background', '--python', GENERATOR, '--', designFile, outFile])
  const line = out.split(/\r?\n/).find((l) => l.includes('objects='))
  if (!existsSync(outFile)) throw new Error(`Blender did not write ${outFile}\n${out.slice(-2000)}`)
  return line ?? ''
}

// Length and width are extents; height is the top above the ground (y = 0), since the body
// shell starts at the underbody, not the road
const sizeOf = ({ min, max }) => ({ x: max[0] - min[0], y: max[1], z: max[2] - min[2] })

async function measure(file) {
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(file)
  const scene = doc.getRoot().listScenes()[0]
  const bodyNode = doc.getRoot().listNodes().find((n) => n.getName() === 'body')
  if (!bodyNode) throw new Error(`${file} has no "body" node`)
  const triangles = doc.getRoot().listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0)
  return { body: sizeOf(getBounds(bodyNode)), overall: sizeOf(getBounds(scene)), triangles: Math.round(triangles) }
}

async function contactSheet(id) {
  const require = createRequire(path.join(REPO_ROOT, 'apps', 'web', 'package.json'))
  const sharp = require('sharp')
  const tiles = await Promise.all(
    SHEET_VIEWS.map((v) => sharp(path.join(SNAPSHOT_DIR, id, `${v}.png`)).resize(TILE.width, TILE.height).toBuffer()),
  )
  const out = path.join(SNAPSHOT_DIR, id, 'sheet.jpg')
  await sharp({ create: { width: TILE.width * 2, height: TILE.height * 2, channels: 3, background: '#000' } })
    .composite(tiles.map((input, i) => ({ input, left: (i % 2) * TILE.width, top: Math.floor(i / 2) * TILE.height })))
    .jpeg({ quality: 80 })
    .toFile(out)
  return out
}

async function snapshot(id) {
  const baseUrl = process.env.SNAPSHOT_BASE_URL
  if (!baseUrl) return { skipped: 'set SNAPSHOT_BASE_URL to the running web app to render snapshots' }
  run(process.execPath, ['scripts/models/snapshot.mjs', id], { SNAPSHOT_BASE_URL: baseUrl })
  return { sheet: path.relative(REPO_ROOT, await contactSheet(id)) }
}

async function writeOriginal(spec, baseP) {
  const all = existsSync(ORIGINALS_FILE) ? JSON.parse(await readFile(ORIGINALS_FILE, 'utf8')) : {}
  const next = { ...all, [spec.id]: originalContent(spec, baseP) }
  const sorted = Object.fromEntries(Object.keys(next).sort().map((id) => [id, next[id]]))
  await writeFile(ORIGINALS_FILE, `${JSON.stringify(sorted, null, 2)}\n`)
}

async function main() {
  const args = process.argv.slice(2)
  const file = args.find((a) => !a.startsWith('--'))
  if (!file) throw new Error('Usage: pnpm car:new <spec.json> [--dry-run] [--no-snapshot]')
  const { spec, base } = await readSpec(path.resolve(file))
  const design = deriveDesign(base, spec)
  const dir = path.join(MODELS_SRC_DIR, spec.id)
  log(`${spec.id}: ${spec.style} from design ${design.derived.from}, ${spec.dimensions.lengthMm} mm long`)
  if (args.includes('--dry-run')) return log(JSON.stringify(design, null, 1))

  await mkdir(dir, { recursive: true })
  const designFile = path.join(dir, 'design.json')
  await writeFile(designFile, `${JSON.stringify(design, null, 2)}\n`)
  await writeFile(path.join(dir, 'spec.json'), `${JSON.stringify(spec, null, 2)}\n`)
  log(`  generate  ${generate(designFile, path.join(dir, 'source.glb'))}`)

  const baseManifest = JSON.parse(await readFile(path.join(MODELS_SRC_DIR, baseModelId(spec.style), 'model.json'), 'utf8'))
  await writeFile(path.join(dir, 'model.json'), prettyJson(carManifest(baseManifest, spec)))
  await writeOriginal(spec, base.P)
  run(process.execPath, ['scripts/models/build.mjs'])
  log(`  check     ${run(process.execPath, ['scripts/models/check.mjs']).trim().split('\n').pop()}`)

  const { body, overall, triangles } = await measure(path.join(dir, 'source.glb'))
  const bytes = (await stat(path.join(MODELS_OUT_DIR, `${spec.id}.glb`))).size
  const qa = qaReport(spec, { body, overall }, { triangles, bytes })
  log(`  qa        ${qa.ok ? 'ok' : `FAILED\n    - ${qa.issues.join('\n    - ')}`}`)
  const shots = args.includes('--no-snapshot') ? { skipped: '--no-snapshot' } : await snapshot(spec.id)
  log(`  snapshot  ${shots.sheet ?? `skipped (${shots.skipped})`}`)

  await mkdir(REPORT_DIR, { recursive: true })
  await writeFile(path.join(REPORT_DIR, `${spec.id}.json`), `${JSON.stringify({ spec, qa, snapshot: shots }, null, 2)}\n`)
  if (!qa.ok) process.exitCode = 1
}

main().catch((err) => {
  process.stderr.write(`${err.message}\n`)
  process.exitCode = 1
})

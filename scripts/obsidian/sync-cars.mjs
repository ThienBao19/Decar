// pnpm car:sync [--dry-run] — builds every Decar car note in the Obsidian vault (folder
// "Decar/Xe Decar") that is new or changed since its last build, through pnpm car:new.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

import { loadBaseDesign, validateSpec } from '../models/generator/derive.mjs'
import { MODELS_SRC_DIR, REPO_ROOT } from '../models/lib.mjs'

import { carSpecFromNote, sameJson } from './car-notes.mjs'
import { CARS_DIR, findVault, readNotes } from './vault.mjs'

const SPECS_DIR = path.join(REPO_ROOT, 'scripts', 'models', 'specs')
const log = (msg) => process.stdout.write(`${msg}\n`)

async function lastBuilt(id) {
  const file = path.join(MODELS_SRC_DIR, id, 'spec.json')
  return existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : null
}

async function checkNote(note) {
  const { spec, errors } = carSpecFromNote(note)
  const base = spec.style ? await loadBaseDesign(spec.style).catch(() => null) : null
  return { spec, errors: [...errors, ...validateSpec(spec, base)] }
}

async function main() {
  const dryRun = process.argv.includes('--dry-run')
  const vault = await findVault()
  const notes = await readNotes(vault, CARS_DIR)
  log(`${notes.length} car notes in ${path.join(vault, CARS_DIR)}`)
  let failed = 0
  for (const note of notes) {
    const { spec, errors } = await checkNote(note)
    if (errors.length) {
      failed += 1
      log(`  ✗ ${note.file}\n    - ${errors.join('\n    - ')}`)
      continue
    }
    if (sameJson(spec, await lastBuilt(spec.id))) {
      log(`  = ${spec.id} unchanged`)
      continue
    }
    log(`  → ${spec.id} ${dryRun ? 'would be built' : 'building'}`)
    if (dryRun) continue
    await mkdir(SPECS_DIR, { recursive: true })
    const specFile = path.join(SPECS_DIR, `${spec.id}.json`)
    await writeFile(specFile, `${JSON.stringify(spec, null, 2)}\n`)
    execFileSync(process.execPath, ['scripts/models/new-car.mjs', specFile, ...process.argv.slice(2)], { cwd: REPO_ROOT, stdio: 'inherit' })
  }
  if (failed) process.exitCode = 1
}

main().catch((err) => {
  process.stderr.write(`${err.message}\n`)
  process.exitCode = 1
})

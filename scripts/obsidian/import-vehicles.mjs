// pnpm obsidian:import [--dry-run] [--production]
//
// Notes with `draft: true` (from pnpm obsidian:todo) are skipped.
// Writes the real-vehicle notes of the Obsidian vault (folder "Decar/Thông số xe") into the
// catalogue: exterior (body type, dimensions, colours) and, when given, engine. Uses
// apps/api/.env DATABASE_URL and refuses any database off this machine unless --production.
import { createRequire } from 'node:module'
import path from 'node:path'

import { REPO_ROOT } from '../models/lib.mjs'

import { vehicleDataFromNote } from './vehicle-notes.mjs'
import { VEHICLES_DIR, findVault, readNotes } from './vault.mjs'

const API_DIR = path.join(REPO_ROOT, 'apps', 'api')
const require = createRequire(path.join(API_DIR, 'package.json'))
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])
const log = (msg) => process.stdout.write(`${msg}\n`)

function connect(allowRemote) {
  require('dotenv').config({ path: path.join(API_DIR, '.env'), quiet: true })
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set (apps/api/.env)')
  const host = new URL(url).hostname
  if (!LOCAL_HOSTS.has(host) && !allowRemote) throw new Error(`DATABASE_URL points at ${host}, not this machine: pass --production to write there`)
  const { PrismaClient } = require('@prisma/client')
  return { prisma: new PrismaClient(), host }
}

const where = (match) => (match.slug ? { slug: match.slug } : {
  make: { equals: match.make, mode: 'insensitive' },
  model: { equals: match.model, mode: 'insensitive' },
  year: match.year,
})

async function apply(prisma, vehicleId, { exterior, engine }) {
  const { colors, ...fields } = exterior
  await prisma.$transaction(async (tx) => {
    const row = await tx.exterior.upsert({ where: { vehicleId }, create: { vehicleId, ...fields }, update: fields })
    await tx.color.deleteMany({ where: { exteriorId: row.id } })
    if (colors.length) await tx.color.createMany({ data: colors.map((c) => ({ ...c, exteriorId: row.id })) })
    if (engine) await tx.engine.upsert({ where: { vehicleId }, create: { vehicleId, ...engine }, update: engine })
  })
}

async function importNote(prisma, note, dryRun) {
  const data = vehicleDataFromNote(note)
  if (data.errors.length) return { ok: false, line: `  ✗ ${note.file}\n    - ${data.errors.join('\n    - ')}` }
  const vehicles = await prisma.vehicle.findMany({ where: where(data.match), select: { id: true, slug: true } })
  if (!vehicles.length) return { ok: false, line: `  ✗ ${note.file}: no catalogue vehicle matches ${JSON.stringify(data.match)}` }
  if (!dryRun) for (const v of vehicles) await apply(prisma, v.id, data)
  const what = `${data.exterior.colors.length} colours${data.engine ? ', engine' : ''}`
  return { ok: true, line: `  ${dryRun ? '→' : '✓'} ${note.file}: ${vehicles.length} vehicle(s), ${what}` }
}

async function main() {
  const dryRun = process.argv.includes('--dry-run')
  const vault = await findVault()
  const all = await readNotes(vault, VEHICLES_DIR)
  // Drafts from pnpm obsidian:todo are skipped until their data is filled and draft is false
  const notes = all.filter((n) => n.data.draft !== true)
  const { prisma, host } = connect(process.argv.includes('--production'))
  log(`${notes.length} vehicle notes (${all.length - notes.length} drafts skipped) in ${path.join(vault, VEHICLES_DIR)} -> ${host}${dryRun ? ' (dry run)' : ''}`)
  try {
    const results = []
    for (const note of notes) results.push(await importNote(prisma, note, dryRun))
    results.forEach((r) => log(r.line))
    if (results.some((r) => !r.ok)) process.exitCode = 1
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((err) => {
  process.stderr.write(`${err.message}\n`)
  process.exitCode = 1
})

// pnpm obsidian:todo [--limit N] [--make NAME] [--dry-run]
//
// Writes draft notes into the vault folder "Decar/Thông số xe" for catalogue cars that have no
// exterior data yet (default 25, newest years first), pre-filled with make, model, year and a
// guessed body type. Never overwrites a note; groups already in the vault are skipped.
// Read-only towards the catalogue: it calls the public API (CATALOG_API_URL to change it).
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

import { REPO_ROOT } from '../models/lib.mjs'

import { draftFileName, draftNote, groupKey, missingGroups } from './todo-notes.mjs'
import { VEHICLES_DIR, findVault, readNotes } from './vault.mjs'

const API_URL = process.env.CATALOG_API_URL ?? 'https://decar-hyyp.vercel.app'
const VPIC_TYPES = path.join(REPO_ROOT, 'apps', 'web', 'src', 'data', 'vpic-types.json')
const PAGE_SIZE = 100
const PAGE_DELAY_MS = 1200 // the catalogue API is rate limited
const DEFAULT_LIMIT = 25
const RATE_LIMITED = 429
const MAX_TRIES = 6
const RETRY_DELAY_MS = 10_000
const log = (msg) => process.stdout.write(`${msg}\n`)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function option(name, fallback) {
  const i = process.argv.indexOf(name)
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}

// A catalogue page, waiting out the API's rate limit (HTTP 429) with growing pauses
async function getPage(page) {
  let status = 0
  for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
    const res = await fetch(`${API_URL}/vehicles?page=${page}&limit=${PAGE_SIZE}`)
    status = res.status
    if (res.ok) return res.json()
    if (status !== RATE_LIMITED) break
    await sleep(RETRY_DELAY_MS * attempt)
  }
  throw new Error(`Catalogue API failed on page ${page} (HTTP ${status})`)
}

async function fetchCatalogue() {
  const vehicles = []
  for (let page = 1, total = Infinity; vehicles.length < total; page++) {
    const json = await getPage(page)
    if (!json?.data?.length) throw new Error(`Catalogue API returned no vehicles for page ${page}`)
    total = json.total
    vehicles.push(...json.data)
    await sleep(PAGE_DELAY_MS)
  }
  return vehicles
}

// The web app's body-style classifier (TypeScript; Node 22.18+ strips the types)
async function classifier() {
  const { classifyBodyStyle, vpicKey } = await import('../../apps/web/src/lib/body-style.ts')
  const types = JSON.parse(await readFile(VPIC_TYPES, 'utf8')).types
  return (make, model) => classifyBodyStyle(make, model, types[vpicKey(make, model)] ?? [])
}

async function main() {
  const limit = Number(option('--limit', DEFAULT_LIMIT))
  const make = option('--make', null)?.toLowerCase()
  const dryRun = process.argv.includes('--dry-run')
  const vault = await findVault()
  const existing = new Set((await readNotes(vault, VEHICLES_DIR))
    .filter(({ data: d }) => d.make && d.model && d.year)
    .map(({ data: d }) => groupKey(d.make, d.model, d.year)))
  const vehicles = (await fetchCatalogue()).filter((v) => !make || v.make.toLowerCase() === make)
  const groups = missingGroups(vehicles, await classifier(), existing)
  log(`${groups.length} car groups without data${make ? ` for ${make}` : ''}; writing ${Math.min(limit, groups.length)}`)
  const folder = path.join(vault, VEHICLES_DIR)
  await mkdir(folder, { recursive: true })
  for (const g of groups.slice(0, limit)) {
    const file = path.join(folder, draftFileName(g))
    if (existsSync(file)) {
      log(`  = ${draftFileName(g)} exists, left alone`)
      continue
    }
    if (!dryRun) {
      // Written beside and renamed, so an interrupted run never leaves a half-written note
      await writeFile(`${file}.tmp`, draftNote(g))
      await rename(`${file}.tmp`, file)
    }
    log(`  ${dryRun ? '→' : '+'} ${draftFileName(g)} (${g.style}, ${g.count} vehicle(s))`)
  }
}

main().catch((err) => {
  process.stderr.write(`${err.message}\n`)
  process.exitCode = 1
})

// Fetches NHTSA vPIC vehicle types for every make/model in the Decar catalogue and writes
// apps/web/src/data/vpic-types.json, the input of classifyBodyStyle() in apps/web/src/lib/body-style.ts.
//
//   pnpm catalog:vpic                         (catalogue from the production API)
//   CATALOG_API_URL=http://localhost:3001 pnpm catalog:vpic
//
// Read-only: it only calls the public catalogue API and vPIC.
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const OUT_FILE = path.join(REPO_ROOT, 'apps', 'web', 'src', 'data', 'vpic-types.json')
const API_URL = process.env.CATALOG_API_URL ?? 'https://decar-hyyp.vercel.app'
const VPIC_URL = 'https://vpic.nhtsa.dot.gov/api/vehicles'
const PAGE_SIZE = 100
const API_PAGE_DELAY_MS = 1200 // the catalogue API is rate limited
const RETRY_DELAY_MS = 5000
const MAX_TRIES = 5
const CONCURRENCY = 4

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Returns parsed JSON, or null after MAX_TRIES (vPIC answers HTML for some make names)
async function getJson(url) {
  for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
    try {
      const res = await fetch(url)
      const text = await res.text()
      if (res.ok && text.startsWith('{')) return JSON.parse(text)
    } catch (err) {
      if (attempt === MAX_TRIES) process.stderr.write(`  ${url}: ${err.message}\n`)
    }
    if (attempt < MAX_TRIES) await sleep(RETRY_DELAY_MS * attempt)
  }
  return null
}

async function fetchCatalogue() {
  const vehicles = []
  let total = Infinity
  for (let page = 1; vehicles.length < total; page++) {
    const json = await getJson(`${API_URL}/vehicles?page=${page}&limit=${PAGE_SIZE}`)
    if (!json?.data?.length) throw new Error(`Catalogue API returned no vehicles for page ${page}`)
    total = json.total
    vehicles.push(...json.data)
    await sleep(API_PAGE_DELAY_MS)
  }
  return vehicles
}

async function typesForMake(make) {
  const json = await getJson(`${VPIC_URL}/GetVehicleTypesForMake/${encodeURIComponent(make)}?format=json`)
  const names = (json?.Results ?? [])
    .filter((r) => r.MakeName.toUpperCase() === make)
    .map((r) => r.VehicleTypeName)
  return [...new Set(names)]
}

async function runPool(jobs, worker) {
  let next = 0
  const lanes = Array.from({ length: CONCURRENCY }, async () => {
    while (next < jobs.length) await worker(jobs[next++])
  })
  await Promise.all(lanes)
}

async function main() {
  const vehicles = await fetchCatalogue()
  const makes = [...new Set(vehicles.map((v) => v.make.toUpperCase()))]
  const makeTypes = new Map()
  await runPool(makes, async (make) => makeTypes.set(make, await typesForMake(make)))

  const makeYears = [...new Set(vehicles.map((v) => `${v.make.toUpperCase()}|${v.year}`))]
  const jobs = makeYears.flatMap((pair) => {
    const [make, year] = pair.split('|')
    return (makeTypes.get(make) ?? []).map((type) => ({ make, year, type }))
  })
  const found = new Map() // "MAKE|model" -> Set of vPIC types
  await runPool(jobs, async ({ make, year, type }) => {
    const url = `${VPIC_URL}/GetModelsForMakeYear/make/${encodeURIComponent(make)}/modelyear/${year}`
      + `/vehicletype/${encodeURIComponent(type)}?format=json`
    const json = await getJson(url)
    for (const r of json?.Results ?? []) {
      const key = `${make}|${r.Model_Name.toLowerCase()}`
      found.set(key, new Set([...(found.get(key) ?? []), type]))
    }
  })

  // Keep only catalogue models, sorted, so the diff stays reviewable
  const keys = [...new Set(vehicles.map((v) => `${v.make.toUpperCase()}|${v.model.toLowerCase()}`))].sort()
  const types = Object.fromEntries(keys.filter((k) => found.has(k)).map((k) => [k, [...found.get(k)].sort()]))
  await writeFile(OUT_FILE, `${JSON.stringify({ source: 'NHTSA vPIC', types }, null, 1)}\n`)
  const missing = keys.length - Object.keys(types).length
  process.stdout.write(`${vehicles.length} vehicles, ${keys.length} models, ${missing} without a vPIC type -> ${OUT_FILE}\n`)
}

main().catch((err) => {
  process.stderr.write(`${err.stack ?? err}\n`)
  process.exit(1)
})

// Real-vehicle data notes (vault folder "Decar/Thông số xe") -> catalogue exterior and engine
// data. A note names its vehicles by slug, or by make + model + year (every trim and market).
import { asList, parseColour } from './vault.mjs'

export const FUEL_TYPES = ['PETROL', 'DIESEL', 'ELECTRIC', 'HYBRID', 'HYDROGEN']
const DIMENSIONS = { lengthMm: [2500, 7000], widthMm: [1400, 2700], heightMm: [1000, 3200], wheelbaseMm: [1800, 4500] }
const ENGINE_KEYS = ['displacementL', 'cylinders', 'fuelType', 'powerKw', 'torqueNm', 'transmission', 'drivetrain']
const YEAR_RANGE = [1950, 2100]
const MAX_COLOURS = 30

const isInt = (v, [lo, hi]) => Number.isInteger(v) && v >= lo && v <= hi
const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null)

function matchOf(d, errors) {
  if (text(d.slug)) return { slug: d.slug.trim() }
  if (!text(d.make) || !text(d.model) || !isInt(d.year, YEAR_RANGE)) {
    errors.push('slug, or make + model + year, to find the vehicle')
    return null
  }
  return { make: d.make.trim(), model: d.model.trim(), year: d.year }
}

function exteriorOf(d, errors) {
  for (const [key, range] of Object.entries(DIMENSIONS)) {
    if (!isInt(d[key], range)) errors.push(`${key}: whole millimetres, ${range.join('-')}`)
  }
  if (!text(d.bodyType)) errors.push('bodyType: e.g. Sedan, SUV, Pickup')
  const colours = asList(d.colors).map(parseColour)
  if (colours.some((c) => c === null)) errors.push('colors: each entry like "Supersonic Red #c0392b"')
  if (colours.length > MAX_COLOURS) errors.push(`colors: at most ${MAX_COLOURS}`)
  return {
    bodyType: text(d.bodyType),
    ...Object.fromEntries(Object.keys(DIMENSIONS).map((k) => [k, d[k]])),
    colors: colours.filter(Boolean).map((c, i) => ({ name: c.name, hexCode: c.hex, isPrimary: i === 0 })),
  }
}

// Engine data is optional, but all-or-nothing: the Engine row needs every field
function engineOf(d, errors) {
  if (!ENGINE_KEYS.some((k) => d[k] !== undefined && d[k] !== null)) return null
  const fuel = String(d.fuelType ?? '').toUpperCase()
  if (typeof d.displacementL !== 'number' || d.displacementL < 0 || d.displacementL > 10) errors.push('displacementL: litres, 0 for electric')
  if (!isInt(d.cylinders, [0, 16])) errors.push('cylinders: 0-16')
  if (!FUEL_TYPES.includes(fuel)) errors.push(`fuelType: one of ${FUEL_TYPES.join(', ')}`)
  if (!isInt(d.powerKw, [1, 1500])) errors.push('powerKw: 1-1500')
  if (!isInt(d.torqueNm, [1, 3000])) errors.push('torqueNm: 1-3000')
  if (!text(d.transmission)) errors.push('transmission: e.g. 8-speed Automatic')
  if (!text(d.drivetrain)) errors.push('drivetrain: FWD, RWD, AWD or 4WD')
  return {
    displacement: d.displacementL, cylinders: d.cylinders, fuelType: fuel, powerKw: d.powerKw,
    torqueNm: d.torqueNm, transmission: text(d.transmission), drivetrain: text(d.drivetrain),
  }
}

// { match, exterior, engine, source, errors } for one note
export function vehicleDataFromNote({ data: d }) {
  const errors = []
  const match = matchOf(d, errors)
  const exterior = exteriorOf(d, errors)
  const engine = engineOf(d, errors)
  // Where the figures came from, so the data can be audited (and is not copied from a paid source)
  if (!text(d.source)) errors.push('source: where the figures come from (brochure, maker site, own measurement)')
  return { match, exterior, engine, source: text(d.source), errors }
}

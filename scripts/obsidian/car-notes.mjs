// Decar car notes (vault folder "Decar/Xe Decar") -> car specs for pnpm car:new. Properties are
// flat so they can be edited in Obsidian's Properties panel; the note body is the page description.
import { asList, parseColour } from './vault.mjs'

const LOOK_KEYS = ['front', 'roof', 'roofRails', 'exhaust', 'cladding']

function wheels(d) {
  if (d.rimIn === undefined && d.tyreWidthMm === undefined && d.tyreRatio === undefined) return {}
  return { wheels: { rimIn: d.rimIn, tyreWidthMm: d.tyreWidthMm, tyreRatio: d.tyreRatio } }
}

function look(d) {
  const set = Object.fromEntries(LOOK_KEYS.filter((k) => d[k] !== undefined && d[k] !== null).map((k) => [k, d[k]]))
  const wheel = d.spokes === undefined ? {} : { wheel: { spokes: d.spokes, twin: d.twinSpokes ?? false } }
  const all = { ...set, ...wheel }
  return Object.keys(all).length ? { look: all } : {}
}

function page(d, body) {
  const highlights = asList(d.highlights).map(String)
  const all = {
    ...(d.tagline ? { tagline: String(d.tagline) } : {}),
    ...(body ? { description: body.replace(/\s+/g, ' ') } : {}),
    ...(highlights.length ? { highlights } : {}),
  }
  return Object.keys(all).length ? { page: all } : {}
}

// { spec, errors } for one note; spec validation proper is derive.mjs validateSpec
export function carSpecFromNote({ data: d, body }) {
  const colours = asList(d.paint).map(parseColour)
  const errors = colours.some((c) => c === null) ? ['paint: each entry like "Ruby Red #8a1f24"'] : []
  const spec = {
    id: d.id,
    title: d.title,
    style: d.style,
    dimensions: { lengthMm: d.lengthMm, widthMm: d.widthMm, heightMm: d.heightMm, wheelbaseMm: d.wheelbaseMm },
    ...wheels(d),
    ...look(d),
    paint: colours.filter(Boolean),
    ...page(d, body),
  }
  return { spec, errors }
}

// Order-insensitive deep equality of two JSON values
export function sameJson(a, b) {
  const norm = (v) => (Array.isArray(v) ? v.map(norm)
    : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, norm(v[k])])) : v)
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b))
}

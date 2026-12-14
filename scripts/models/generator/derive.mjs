// Derives a full generator design from a short car spec: the hand-tuned design of the same body
// style, resized to the spec's dimensions. Everything car.py places in absolute metres (door and
// mirror positions, lamp lifts, tailgate heights) moves with the body so the details stay on it.
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const DESIGN_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'designs')

// Body style -> the hand-tuned design every car of that style starts from
export const STYLE_BASES = { sedan: 's1', suv: 'x1', coupe: 'c1', wagon: 'w1', hatchback: 'h1', van: 'v1', pickup: 'p1' }

// How far a spec may move from its base before the base's proportions stop working
export const LIMITS = { length: 0.12, width: 0.08, height: 0.1, wheelbase: 0.12, tyreRadius: 0.08 }
export const OVERHANG_RANGE_M = [0.6, 1.3]
export const RIM_RANGE_IN = [16, 23]
export const TYRE_WIDTH_RANGE_MM = [185, 335]
export const TYRE_RATIO_RANGE = [0.25, 0.7]

const MM = 1000
const INCH_M = 0.0254
// Reference heights (m) of the details the *_dz offsets lift, as car.py places them on the sedan
const LAMP_FRONT_Z = 0.75
const LAMP_REAR_Z = 0.9
const CABIN_Z = 1.0
const MIRROR_Z = 1.03
// car.py's tailgate() defaults, for bases that do not set tailgate_z
export const DEFAULT_TAILGATE = { gap: [1.06, 1.5], gap_y: 0.74, garnish: 0.93, brake: 1.555, wiper: 1.3, badge: 1.0 }
// Optional look of a spec; anything left out keeps the base design's choice
export const LOOK_OPTIONS = {
  front: ['standard', 'led-bar'],
  roof: ['body', 'black'],
  cladding: ['body', 'rugged'],
}
export const SPOKE_RANGE = [5, 12]
// Wheel-arch lips and the splitter/diffuser finish of each cladding, from S1 (body) and X1 (rugged)
const CLADDING = {
  body: { arch_lip: ['paint', 0.011, 0.041], skid_key: 'grille' },
  rugged: { arch_lip: ['trim', 0.03, 0.05], skid_key: 'chrome' },
}
const ID_PATTERN = /^decar-[a-z0-9]+(-[a-z0-9]+)*$/
const HEX_PATTERN = /^#[0-9a-f]{6}$/i

export async function loadBaseDesign(style) {
  return JSON.parse(await readFile(path.join(DESIGN_DIR, `${STYLE_BASES[style]}.json`), 'utf8'))
}

export function tyreRadius(rimIn, tyreW, tyreRatio) {
  return (rimIn * INCH_M) / 2 + tyreW * tyreRatio
}

const within = (value, [lo, hi]) => typeof value === 'number' && value >= lo && value <= hi
const ratioOk = (value, base, limit) => typeof value === 'number' && Math.abs(value / base - 1) <= limit + 1e-9

function checkIdentity(spec, errors) {
  if (!ID_PATTERN.test(spec.id ?? '')) errors.push('id: lower-case "decar-<name>", e.g. decar-x2')
  if (typeof spec.title !== 'string' || !spec.title.trim()) errors.push('title: required')
  if (!(spec.style in STYLE_BASES)) errors.push(`style: one of ${Object.keys(STYLE_BASES).join(', ')}`)
}

function checkWheels(wheels, base, errors) {
  if (wheels === undefined) return
  const { rimIn, tyreWidthMm, tyreRatio } = wheels
  if (!within(rimIn, RIM_RANGE_IN)) errors.push(`wheels.rimIn: ${RIM_RANGE_IN.join('-')}`)
  if (!within(tyreWidthMm, TYRE_WIDTH_RANGE_MM)) errors.push(`wheels.tyreWidthMm: ${TYRE_WIDTH_RANGE_MM.join('-')}`)
  if (!within(tyreRatio, TYRE_RATIO_RANGE)) errors.push(`wheels.tyreRatio: ${TYRE_RATIO_RANGE.join('-')}`)
  if (errors.length) return
  const r = tyreRadius(rimIn, tyreWidthMm / MM, tyreRatio)
  const r0 = tyreRadius(base.P.rim_in, base.P.tyre_w, base.P.tyre_ratio)
  if (!ratioOk(r, r0, LIMITS.tyreRadius)) errors.push(`wheels: tyre diameter must stay within ${LIMITS.tyreRadius * 100}% of the base (${Math.round(r0 * 2 * MM)} mm)`)
}

function checkDimensions(dims, base, errors) {
  const P = base.P
  for (const key of ['length', 'width', 'height', 'wheelbase']) {
    const value = dims?.[`${key}Mm`]
    if (!ratioOk(value / MM, P[key], LIMITS[key])) {
      errors.push(`dimensions.${key}Mm: within ${LIMITS[key] * 100}% of the ${Math.round(P[key] * MM)} mm base`)
    }
  }
  if (errors.length) return
  const { front, rear } = overhangs(base, dims)
  if (!within(front, OVERHANG_RANGE_M) || !within(rear, OVERHANG_RANGE_M)) {
    errors.push(`dimensions: length minus wheelbase leaves overhangs outside ${OVERHANG_RANGE_M.join('-')} m`)
  }
}

function checkLook(look, errors) {
  if (look === undefined) return
  if (typeof look !== 'object' || look === null) return errors.push('look: an object')
  for (const [key, values] of Object.entries(LOOK_OPTIONS)) {
    if (look[key] !== undefined && !values.includes(look[key])) errors.push(`look.${key}: one of ${values.join(', ')}`)
  }
  for (const key of ['roofRails', 'exhaust']) {
    if (look[key] !== undefined && typeof look[key] !== 'boolean') errors.push(`look.${key}: true or false`)
  }
  const wheel = look.wheel
  if (wheel === undefined) return
  if (!Number.isInteger(wheel.spokes) || !within(wheel.spokes, SPOKE_RANGE)) errors.push(`look.wheel.spokes: whole number ${SPOKE_RANGE.join('-')}`)
  if (wheel.twin !== undefined && typeof wheel.twin !== 'boolean') errors.push('look.wheel.twin: true or false')
}

// Design keys of a spec's look; keys the look does not set are left to the base
export function lookDesign(base, look = {}) {
  const baseCladding = base.skid_key === 'chrome' ? 'rugged' : 'body'
  return {
    ...(look.front ? { front: look.front === 'led-bar' ? 'coupe' : null } : {}),
    ...(look.roof ? { black_roof: look.roof === 'black' } : {}),
    ...(look.roofRails === undefined ? {} : { roof_rails: look.roofRails }),
    ...(look.exhaust === undefined ? {} : { exhaust: look.exhaust }),
    ...(look.cladding && look.cladding !== baseCladding ? CLADDING[look.cladding] : {}),
    ...(look.wheel ? { wheel_spokes: look.wheel.spokes, wheel_twin: look.wheel.twin ?? false } : {}),
  }
}

function checkPaint(paint, errors) {
  if (!Array.isArray(paint) || paint.length < 1 || paint.length > 8) return errors.push('paint: 1-8 presets')
  if (paint.some((p) => typeof p?.name !== 'string' || !HEX_PATTERN.test(p?.hex ?? ''))) {
    errors.push('paint: each preset needs a name and a #rrggbb hex')
  }
}

// Returns a list of problems; empty means the spec can be built
export function validateSpec(spec, base) {
  const errors = []
  checkIdentity(spec, errors)
  if (!base) return errors
  const dimErrors = []
  checkDimensions(spec.dimensions, base, dimErrors)
  checkWheels(spec.wheels, base, errors)
  checkPaint(spec.paint, errors)
  checkLook(spec.look, errors)
  return [...errors, ...dimErrors]
}

// Extra length beyond the wheelbase change goes half to each overhang
export function overhangs(base, dims) {
  const P = base.P
  const rear0 = P.length - P.wheelbase - P.front_overhang
  const spare = (dims.lengthMm / MM - P.length - (dims.wheelbaseMm / MM - P.wheelbase)) / 2
  return { front: P.front_overhang + spare, rear: rear0 + spare }
}

const round = (v) => Math.round(v * 1e4) / 1e4
const scaleZ = (points, k) => points.map(([u, z]) => [u, round(z * k)])
const scaleY = (points, k) => points.map(([u, y]) => [u, round(y * k)])
const lift = (dz, ref, k) => round((ref + dz) * k - ref)

function deriveP(base, spec) {
  const P = base.P
  const d = spec.dimensions
  const width = d.widthMm / MM
  const w = spec.wheels
  return {
    ...P,
    length: d.lengthMm / MM,
    width,
    height: d.heightMm / MM,
    wheelbase: d.wheelbaseMm / MM,
    track: round(P.track + (width - P.width)),
    front_overhang: round(overhangs(base, d).front),
    ...(w ? { rim_in: w.rimIn, tyre_w: w.tyreWidthMm / MM, tyre_ratio: w.tyreRatio } : {}),
  }
}

function deriveTailgate(base, kz, ky) {
  if (!base.tailgate) return {}
  const t = { ...DEFAULT_TAILGATE, ...base.tailgate_z }
  return {
    tailgate_z: {
      gap: t.gap.map((z) => round(z * kz)),
      gap_y: round(t.gap_y * ky),
      garnish: round(t.garnish * kz),
      brake: round(t.brake * kz),
      wiper: t.wiper === null ? null : round(t.wiper * kz),
      badge: round(t.badge * kz),
    },
  }
}

// Absolute x positions: front details follow the front axle, rear ones the rear axle / tail
function deriveX(base, P) {
  const front0 = base.P.length / 2 - base.P.front_overhang
  const front = P.length / 2 - P.front_overhang
  const df = front - front0
  const dr = front - P.wheelbase - (front0 - base.P.wheelbase)
  const dTail = (base.P.length - P.length) / 2
  const out = { dx: round((base.dx ?? 0) + df) }
  for (const key of ['mirror_dx', 'hood_x', 'cabin_dx']) if (base[key] !== undefined) out[key] = round(base[key] + df)
  if (base.rear_door_x !== undefined && base.rear_door_x !== null) out.rear_door_x = round(base.rear_door_x + dr)
  if (base.trunk_gap_x !== undefined && base.trunk_gap_x !== null) out.trunk_gap_x = round(base.trunk_gap_x + dTail)
  return out
}

export function deriveDesign(base, spec) {
  const P = deriveP(base, spec)
  const kz = P.height / base.P.height
  const ky = P.width / base.P.width
  const halfWidthDelta = (P.width - base.P.width) / 2
  return {
    ...base,
    P,
    TOP: scaleZ(base.TOP, kz),
    BELT: scaleZ(base.BELT, kz),
    PLAN: scaleY(base.PLAN, ky),
    front_dz: lift(base.front_dz, LAMP_FRONT_Z, kz),
    rear_dz: lift(base.rear_dz, LAMP_REAR_Z, kz),
    cabin_dz: lift(base.cabin_dz, CABIN_Z, kz),
    mirror_dz: lift(base.mirror_dz, MIRROR_Z, kz),
    mirror_dy: round(base.mirror_dy + halfWidthDelta),
    door_top: round(base.door_top * kz),
    handle_z: round(base.handle_z * kz),
    ...(base.bed ? { bed: [base.bed[0], base.bed[1], round(base.bed[2] * kz)] } : {}),
    ...deriveTailgate(base, kz, ky),
    ...deriveX(base, P),
    ...lookDesign(base, spec.look),
    derived: { from: STYLE_BASES[spec.style], spec: spec.id },
  }
}

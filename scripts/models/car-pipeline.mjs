// Pure helpers of the car pipeline (new-car.mjs): the studio manifest of a generated car and the
// QA checks on the built model. Kept free of I/O so they can be unit tested.
import { STYLE_BASES } from './generator/derive.mjs'

const MM = 1000
// The body shell must match the spec closely; the whole model is allowed to stick out of it by
// the exhaust tips, plates, mirrors and roof rails, but not by more than these margins.
// Width allows for rear haunches, which bulge past the nominal width (the C1 by 2.8%)
export const QA_BODY_BANDS = { length: [-0.015, 0.015], width: [-0.02, 0.035], height: [-0.03, 0.03] }
export const QA_OVERALL_EXTRA_M = { length: 0.3, width: 0.5, height: 0.15 }
export const QA_MAX_TRIANGLES = 200_000
export const QA_MAX_GLB_BYTES = 800 * 1024

export const baseModelId = (style) => `decar-${STYLE_BASES[style]}`

// model.json for a generated car: the base car's studio setup with the spec's name, size and paint
export function carManifest(baseManifest, spec) {
  return {
    ...baseManifest,
    id: spec.id,
    title: spec.title,
    original: true,
    match: [],
    credit: {
      ...baseManifest.credit,
      source: `scripts/models/new-car.mjs (spec ${spec.id}, from design ${STYLE_BASES[spec.style]})`,
    },
    studio: {
      ...baseManifest.studio,
      lengthM: spec.dimensions.lengthMm / MM,
      paint: { ...baseManifest.studio.paint, presets: spec.paint.map(({ name, hex }) => ({ name, hex })) },
    },
  }
}

const relative = (actual, expected) => actual / expected - 1
const outside = (value, [lo, hi]) => value < lo || value > hi

const AXES = { length: 'x', height: 'y', width: 'z' }

// body / overall: bounding-box sizes in metres {x: length, y: height, z: width}
export function qaReport(spec, { body, overall }, stats) {
  const want = { length: spec.dimensions.lengthMm / MM, height: spec.dimensions.heightMm / MM, width: spec.dimensions.widthMm / MM }
  const issues = []
  for (const [dim, axis] of Object.entries(AXES)) {
    const off = relative(body[axis], want[dim])
    if (outside(off, QA_BODY_BANDS[dim])) issues.push(`body ${dim} ${body[axis].toFixed(3)} m is ${(off * 100).toFixed(1)}% off the spec`)
    const extra = overall[axis] - want[dim]
    if (extra > QA_OVERALL_EXTRA_M[dim]) issues.push(`model ${dim} ${overall[axis].toFixed(3)} m sticks out ${extra.toFixed(2)} m past the spec`)
  }
  if (stats.triangles > QA_MAX_TRIANGLES) issues.push(`${stats.triangles} triangles, budget ${QA_MAX_TRIANGLES}`)
  if (stats.bytes > QA_MAX_GLB_BYTES) issues.push(`${Math.round(stats.bytes / 1024)} KB web model, budget ${QA_MAX_GLB_BYTES / 1024} KB`)
  return {
    ok: issues.length === 0,
    issues,
    measured: { body, overall, ...stats },
  }
}

const BODY_LABELS = {
  sedan: 'Sedan', suv: 'SUV', coupe: 'Coupe', wagon: 'Wagon', hatchback: 'Hatchback', van: 'Van', pickup: 'Pickup',
}
const PERCENT = 100

function wheelsLabel(spec, baseP) {
  const w = spec.wheels ?? { rimIn: baseP.rim_in, tyreWidthMm: baseP.tyre_w * MM, tyreRatio: baseP.tyre_ratio }
  return `${w.rimIn} in, ${Math.round(w.tyreWidthMm)}/${Math.round(w.tyreRatio * PERCENT)}`
}

// Originals page copy for a generated car; spec.page overrides any of the defaults
export function originalContent(spec, baseP) {
  const d = spec.dimensions
  const label = BODY_LABELS[spec.style]
  const lengthM = (d.lengthMm / MM).toFixed(2)
  const page = spec.page ?? {}
  return {
    bodyType: label,
    tagline: page.tagline ?? `A ${lengthM} m ${label.toLowerCase()} from the Decar generator.`,
    description: page.description ??
      `The ${spec.title} was built automatically from a short spec: the ${baseModelId(spec.style).replace('decar-', '').toUpperCase()} ${label.toLowerCase()} design resized to ${d.lengthMm} x ${d.widthMm} x ${d.heightMm} mm on a ${d.wheelbaseMm} mm wheelbase.`,
    specs: { lengthMm: d.lengthMm, widthMm: d.widthMm, heightMm: d.heightMm, wheelbaseMm: d.wheelbaseMm, wheels: wheelsLabel(spec, baseP) },
    highlights: page.highlights ?? [
      `Generated from the ${label.toLowerCase()} design, resized to its own dimensions`,
      `${spec.paint.length} paint colours: ${spec.paint.map((p) => p.name).join(', ')}`,
      'Size, triangle budget and parts contract checked automatically',
    ],
  }
}

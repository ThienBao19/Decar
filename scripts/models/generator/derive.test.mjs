import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { DEFAULT_TAILGATE, LIMITS, STYLE_BASES, deriveDesign, loadBaseDesign, lookDesign, overhangs, validateSpec } from './derive.mjs'

const MM = 1000

function specFor(base, style, over = {}) {
  const P = base.P
  return {
    id: 'decar-test',
    title: 'Decar Test',
    style,
    dimensions: {
      lengthMm: P.length * MM, widthMm: P.width * MM, heightMm: P.height * MM, wheelbaseMm: P.wheelbase * MM,
      ...over,
    },
    paint: [{ name: 'Graphite', hex: '#3a3d42' }],
  }
}

describe('deriveDesign', () => {
  it('returns the base design unchanged for the base dimensions, for every style', async () => {
    for (const style of Object.keys(STYLE_BASES)) {
      const base = await loadBaseDesign(style)
      const { derived, ...design } = deriveDesign(base, specFor(base, style))
      assert.equal(derived.from, STYLE_BASES[style])
      for (const [key, value] of Object.entries(design)) {
        if (key === 'dx' && base.dx === undefined) assert.equal(value, 0)
        else if (key === 'tailgate_z') assert.deepEqual(value, { ...DEFAULT_TAILGATE, ...base.tailgate_z })
        else assert.deepEqual(value, base[key], `${style}.${key}`)
      }
    }
  })

  it('scales heights, widths and moves front details with the front axle', async () => {
    const base = await loadBaseDesign('suv')
    const d = deriveDesign(base, specFor(base, 'suv', { lengthMm: 4950, widthMm: 1980, heightMm: 1800, wheelbaseMm: 3050 }))
    const kz = 1.8 / base.P.height
    assert.equal(d.P.length, 4.95)
    assert.equal(d.door_top, Math.round(base.door_top * kz * 1e4) / 1e4)
    assert.equal(Math.max(...d.PLAN.map(([, y]) => y)), Math.round(Math.max(...base.PLAN.map(([, y]) => y)) * (1.98 / base.P.width) * 1e4) / 1e4)
    const frontAxle = (P) => P.length / 2 - P.front_overhang
    assert.ok(Math.abs(d.dx - (frontAxle(d.P) - frontAxle(base.P))) < 1e-4)
    assert.ok(Math.abs(d.P.track - (base.P.track + 0.06)) < 1e-9)
  })

  it('keeps the rear overhang growing with the extra length', async () => {
    const base = await loadBaseDesign('sedan')
    const o = overhangs(base, { lengthMm: 5000, wheelbaseMm: base.P.wheelbase * MM })
    const rear0 = base.P.length - base.P.wheelbase - base.P.front_overhang
    assert.ok(Math.abs(o.front - base.P.front_overhang - 0.09) < 1e-9)
    assert.ok(Math.abs(o.rear - rear0 - 0.09) < 1e-9)
  })
})

describe('validateSpec', () => {
  it('returns no errors for a spec inside the limits', async () => {
    const base = await loadBaseDesign('sedan')
    assert.deepEqual(validateSpec(specFor(base, 'sedan', { lengthMm: 4950 }), base), [])
  })

  it('returns errors for a bad id, style and paint', () => {
    const errors = validateSpec({ id: 'Car 1', title: '', style: 'tank', paint: [] }, null)
    assert.equal(errors.length, 3)
  })

  it('returns an error for dimensions past the limits', async () => {
    const base = await loadBaseDesign('coupe')
    const tooLong = base.P.length * (1 + LIMITS.length + 0.05) * MM
    const errors = validateSpec(specFor(base, 'coupe', { lengthMm: tooLong }), base)
    assert.ok(errors.some((e) => e.startsWith('dimensions.lengthMm')))
  })

  it('returns an error for tyres that would not fit the arches', async () => {
    const base = await loadBaseDesign('sedan')
    const spec = { ...specFor(base, 'sedan'), wheels: { rimIn: 22, tyreWidthMm: 285, tyreRatio: 0.6 } }
    assert.ok(validateSpec(spec, base).some((e) => e.startsWith('wheels:')))
  })
})

describe('lookDesign', () => {
  it('returns nothing for no look, so the base design stands', async () => {
    assert.deepEqual(lookDesign(await loadBaseDesign('sedan')), {})
  })

  it('returns the design keys of every look option', async () => {
    const base = await loadBaseDesign('sedan')
    const d = lookDesign(base, {
      front: 'led-bar', roof: 'black', roofRails: true, exhaust: false, cladding: 'rugged', wheel: { spokes: 5, twin: true },
    })
    assert.deepEqual(d, {
      front: 'coupe', black_roof: true, roof_rails: true, exhaust: false,
      arch_lip: ['trim', 0.03, 0.05], skid_key: 'chrome', wheel_spokes: 5, wheel_twin: true,
    })
  })

  it('keeps the base arch lips when the cladding matches the base', async () => {
    const base = await loadBaseDesign('pickup')
    assert.deepEqual(lookDesign(base, { cladding: 'rugged' }), {})
  })

  it('returns errors for unknown look values', async () => {
    const base = await loadBaseDesign('sedan')
    const spec = { ...specFor(base, 'sedan'), look: { front: 'mesh', roofRails: 'yes', wheel: { spokes: 3 } } }
    assert.equal(validateSpec(spec, base).length, 3)
  })
})

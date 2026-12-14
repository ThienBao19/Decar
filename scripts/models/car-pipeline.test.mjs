import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { QA_MAX_TRIANGLES, baseModelId, carManifest, originalContent, qaReport } from './car-pipeline.mjs'

const SPEC = {
  id: 'decar-x2',
  title: 'Decar X2',
  style: 'suv',
  dimensions: { lengthMm: 4900, widthMm: 1950, heightMm: 1750, wheelbaseMm: 3000 },
  paint: [{ name: 'Moss', hex: '#3d4a3a' }],
}
const BASE = {
  id: 'decar-x1',
  title: 'Decar X1',
  original: true,
  match: [],
  credit: { author: 'Decar', license: 'Proprietary', source: 'x1' },
  studio: { lengthM: 4.75, forward: '+x', paint: { materials: ['paint'], presets: [{ name: 'Old', hex: '#000000' }] } },
}

describe('carManifest', () => {
  it('returns the base studio setup with the spec name, length and paint', () => {
    const m = carManifest(BASE, SPEC)
    assert.equal(m.id, 'decar-x2')
    assert.equal(m.title, 'Decar X2')
    assert.equal(m.studio.lengthM, 4.9)
    assert.deepEqual(m.studio.paint, { materials: ['paint'], presets: [{ name: 'Moss', hex: '#3d4a3a' }] })
    assert.equal(m.studio.forward, '+x')
    assert.match(m.credit.source, /decar-x2/)
    assert.equal(BASE.studio.lengthM, 4.75)
  })

  it('returns the base model id for a style', () => {
    assert.equal(baseModelId('pickup'), 'decar-p1')
  })
})

describe('qaReport', () => {
  const stats = { triangles: 120_000, bytes: 300 * 1024 }

  it('returns ok for a model a little longer and wider than the body', () => {
    const r = qaReport(SPEC, { body: { x: 4.92, y: 1.76, z: 1.95 }, overall: { x: 5.05, y: 1.82, z: 2.35 } }, stats)
    assert.deepEqual(r.issues, [])
    assert.equal(r.ok, true)
  })

  it('returns issues for a wrong size and a blown triangle budget', () => {
    const r = qaReport(SPEC, { body: { x: 4.5, y: 1.5, z: 1.8 }, overall: { x: 4.6, y: 1.6, z: 2.6 } }, { ...stats, triangles: QA_MAX_TRIANGLES + 1 })
    assert.equal(r.ok, false)
    assert.equal(r.issues.length, 5)
  })
})

describe('originalContent', () => {
  const baseP = { rim_in: 21, tyre_w: 0.275, tyre_ratio: 0.45 }

  it('returns default page copy built from the spec', () => {
    const c = originalContent(SPEC, baseP)
    assert.equal(c.bodyType, 'SUV')
    assert.equal(c.specs.lengthMm, 4900)
    assert.equal(c.specs.wheels, '21 in, 275/45')
    assert.match(c.tagline, /4\.90 m suv/)
    assert.ok(c.highlights.length >= 3)
  })

  it('returns the spec page text when given', () => {
    const c = originalContent({ ...SPEC, page: { tagline: 'Big.', highlights: ['a', 'b', 'c'] } }, baseP)
    assert.equal(c.tagline, 'Big.')
    assert.deepEqual(c.highlights, ['a', 'b', 'c'])
  })
})

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { carSpecFromNote, sameJson } from './car-notes.mjs'
import { draftFileName, draftNote, groupKey, missingGroups } from './todo-notes.mjs'
import { vehicleDataFromNote } from './vehicle-notes.mjs'
import { parseColour, parseNote, parseProperties } from './vault.mjs'

const CAR_NOTE = `---
id: decar-x4
title: Decar X4
style: suv
lengthMm: 4700
widthMm: 1930
heightMm: 1650
wheelbaseMm: 2880
rimIn: 20
tyreWidthMm: 255
tyreRatio: 0.45
front: led-bar
roof: black
roofRails: false
spokes: 6
paint:
  - "Signal Orange #c4521c"
  - "Graphite #3a3d42"
tagline: A sporty crossover.
highlights:
  - One
  - Two
---
Built from a note.
Second line.
`

describe('parseNote', () => {
  it('returns the frontmatter and the body', () => {
    const { data, body } = parseNote(CAR_NOTE)
    assert.equal(data.id, 'decar-x4')
    assert.equal(body, 'Built from a note.\nSecond line.')
  })

  it('returns empty data for a note without frontmatter', () => {
    assert.deepEqual(parseNote('# Just text'), { data: {}, body: '# Just text' })
  })
})

describe('parseColour', () => {
  it('returns the name and lower-case hex', () => {
    assert.deepEqual(parseColour('Ruby Red #8A1F24'), { name: 'Ruby Red', hex: '#8a1f24' })
  })

  it('returns null without a name or hex', () => {
    assert.equal(parseColour('#8a1f24'), null)
    assert.equal(parseColour('Ruby Red'), null)
  })
})

describe('carSpecFromNote', () => {
  it('returns a car spec with wheels, look and page from flat properties', () => {
    const { spec, errors } = carSpecFromNote(parseNote(CAR_NOTE))
    assert.deepEqual(errors, [])
    assert.deepEqual(spec.dimensions, { lengthMm: 4700, widthMm: 1930, heightMm: 1650, wheelbaseMm: 2880 })
    assert.deepEqual(spec.wheels, { rimIn: 20, tyreWidthMm: 255, tyreRatio: 0.45 })
    assert.deepEqual(spec.look, { front: 'led-bar', roof: 'black', roofRails: false, wheel: { spokes: 6, twin: false } })
    assert.deepEqual(spec.paint[0], { name: 'Signal Orange', hex: '#c4521c' })
    assert.deepEqual(spec.page, { tagline: 'A sporty crossover.', description: 'Built from a note. Second line.', highlights: ['One', 'Two'] })
  })

  it('returns a spec without optional blocks when they are not set', () => {
    const { spec } = carSpecFromNote({ data: { id: 'decar-a', paint: ['A #000000'] }, body: '' })
    assert.equal('wheels' in spec, false)
    assert.equal('look' in spec, false)
    assert.equal('page' in spec, false)
  })

  it('returns an error for a paint entry without a hex', () => {
    assert.equal(carSpecFromNote({ data: { paint: ['Red'] }, body: '' }).errors.length, 1)
  })
})

describe('sameJson', () => {
  it('returns true for the same values in another key order', () => {
    assert.equal(sameJson({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 }), true)
    assert.equal(sameJson({ a: 1 }, { a: 2 }), false)
    assert.equal(sameJson({ a: 1 }, null), false)
  })
})

const VEHICLE = {
  make: 'Toyota', model: 'Camry', year: 2024, bodyType: 'Sedan',
  lengthMm: 4885, widthMm: 1840, heightMm: 1445, wheelbaseMm: 2825,
  colors: ['Blueprint #2E4A7A', 'Ice Cap #F5F5F0'], source: 'Toyota brochure',
}

describe('vehicleDataFromNote', () => {
  it('returns the match, exterior with a primary first colour, and no engine', () => {
    const r = vehicleDataFromNote({ data: VEHICLE })
    assert.deepEqual(r.errors, [])
    assert.deepEqual(r.match, { make: 'Toyota', model: 'Camry', year: 2024 })
    assert.equal(r.exterior.lengthMm, 4885)
    assert.deepEqual(r.exterior.colors.map((c) => [c.hexCode, c.isPrimary]), [['#2e4a7a', true], ['#f5f5f0', false]])
    assert.equal(r.engine, null)
  })

  it('returns a slug match when a slug is given', () => {
    assert.deepEqual(vehicleDataFromNote({ data: { ...VEHICLE, slug: 'toyota-camry-2024-xse-v6-us' } }).match, { slug: 'toyota-camry-2024-xse-v6-us' })
  })

  it('returns the engine when every engine field is set', () => {
    const engine = { displacementL: 2.5, cylinders: 4, fuelType: 'hybrid', powerKw: 168, torqueNm: 221, transmission: 'eCVT', drivetrain: 'FWD' }
    const r = vehicleDataFromNote({ data: { ...VEHICLE, ...engine } })
    assert.deepEqual(r.errors, [])
    assert.equal(r.engine.fuelType, 'HYBRID')
    assert.equal(r.engine.displacement, 2.5)
  })

  it('returns errors for bad dimensions, a partial engine and a missing source', () => {
    const r = vehicleDataFromNote({ data: { ...VEHICLE, lengthMm: 48.85, powerKw: 168, source: '' } })
    assert.ok(r.errors.some((e) => e.startsWith('lengthMm')))
    assert.ok(r.errors.some((e) => e.startsWith('fuelType')))
    assert.ok(r.errors.some((e) => e.startsWith('source')))
  })

  it('returns an error when the vehicle cannot be identified', () => {
    assert.ok(vehicleDataFromNote({ data: { ...VEHICLE, year: undefined } }).errors.some((e) => e.startsWith('slug')))
  })
})

describe('parseProperties', () => {
  it('returns text, numbers, booleans, nulls and both list forms', () => {
    const d = parseProperties([
      'title: Decar X4', 'n: 4700', 'r: 0.45', 'neg: -2', 'on: true', 'off: false', 'none:',
      'quoted: "Ruby Red #8a1f24"', 'single: \'a: b\'', 'inline: [a, 2, true]', 'list:', '  - "One #000000"', '  - Two', '- Three',
    ].join('\n'))
    assert.deepEqual(d, {
      title: 'Decar X4', n: 4700, r: 0.45, neg: -2, on: true, off: false, none: null,
      quoted: 'Ruby Red #8a1f24', single: 'a: b', inline: ['a', 2, true], list: ['One #000000', 'Two', 'Three'],
    })
  })

  it('throws on a line it cannot read', () => {
    assert.throws(() => parseProperties('  stray text'), /Cannot read/)
  })
})

describe('missingGroups', () => {
  const classify = (make, model) => (model === 'Trailer' ? 'trailer' : 'sedan')
  const vehicles = [
    { make: 'TOYOTA', model: 'Camry', year: 2024, bodyType: null },
    { make: 'TOYOTA', model: 'Camry', year: 2024, bodyType: null },
    { make: 'TOYOTA', model: 'Camry', year: 2025, bodyType: null },
    { make: 'HONDA', model: 'Civic', year: 2025, bodyType: 'Sedan' },
    { make: 'ACME', model: 'Trailer', year: 2025, bodyType: null },
    { make: 'AUDI', model: 'A4', year: 2025, bodyType: null },
  ]

  it('returns passenger groups without data, newest first, counting their vehicles', () => {
    const groups = missingGroups(vehicles, classify)
    assert.deepEqual(groups.map((g) => `${g.make} ${g.model} ${g.year} ${g.count}`), ['AUDI A4 2025 1', 'TOYOTA Camry 2025 1', 'TOYOTA Camry 2024 2'])
  })

  it('returns groups that have a body type but unknown dimensions', () => {
    const groups = missingGroups([
      { make: 'TOYOTA', model: 'RAV4', year: 2025, bodyType: 'Small Sport Utility Vehicle 2WD', hasDimensions: false },
      { make: 'HONDA', model: 'Civic', year: 2025, bodyType: 'Sedan', hasDimensions: true },
    ], classify)
    assert.deepEqual(groups.map((g) => g.model), ['RAV4'])
  })

  it('leaves out groups the vault already has', () => {
    const groups = missingGroups(vehicles, classify, new Set([groupKey('Toyota', 'camry', 2025)]))
    assert.equal(groups.some((g) => g.year === 2025 && g.model === 'Camry'), false)
  })
})

describe('draftNote', () => {
  const g = { make: 'MERCEDES-BENZ', model: 'GLC 300', year: 2025, style: 'suv', count: 2 }

  it('returns a draft the vehicle parser reads back, with a safe file name', () => {
    const { data } = parseNote(draftNote(g))
    assert.equal(data.draft, true)
    assert.deepEqual([data.make, data.model, data.year, data.bodyType], ['MERCEDES-BENZ', 'GLC 300', 2025, 'SUV'])
    assert.equal(data.lengthMm, null)
    assert.equal(draftFileName(g), 'Mercedes-Benz GLC 300 2025.md')
    assert.equal(draftFileName({ ...g, model: 'A/B: C' }), 'Mercedes-Benz A-B- C 2025.md')
  })
})

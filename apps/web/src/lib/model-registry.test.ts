import { describe, it, expect } from 'vitest'

import {
  assetUrl, findModelForVehicle, getStudioModel, listCredits, listStudioModels, modelPath, resolveStudioModel,
} from './model-registry'

// The hand-designed Decar originals; pipeline-generated ones come on top
const CURATED_ORIGINALS = ['decar-c1', 'decar-h1', 'decar-p1', 'decar-s1', 'decar-v1', 'decar-w1', 'decar-x1']

describe('model-registry', () => {
  it('returns the model whose longest alias matches', () => {
    expect(findModelForVehicle('BMW', 'M4 Competition')?.id).toBe('bmw-m4-g82')
    expect(findModelForVehicle('Porsche', '911 GT3 RS')?.id).toBe('porsche-911-gt3')
  })

  it('returns null when no alias matches', () => {
    expect(findModelForVehicle('Skoda', 'Octavia')).toBeNull()
  })

  it('matches whole words, so a longer model name is not mistaken for a shorter one', () => {
    expect(findModelForVehicle('BMW', 'M440i')).toBeNull()
    expect(findModelForVehicle('BMW', 'M40i')).toBeNull()
    expect(findModelForVehicle('BMW', 'M4')?.id).toBe('bmw-m4-g82')
  })

  it('ignores case and punctuation in names', () => {
    expect(findModelForVehicle('PORSCHE', '911-GT3')?.id).toBe('porsche-911-gt3')
    expect(findModelForVehicle('bmw', 'M4 (G82)')?.id).toBe('bmw-m4-g82')
  })

  it('returns studio models only when they meet the realism bar', () => {
    expect(getStudioModel('BMW', 'M4', 2024)?.studio?.lengthM).toBeGreaterThan(4)
    expect(getStudioModel('Porsche', '911 GT3', 2024)).toBeNull()
  })

  it('returns a studio model only for the generation it depicts', () => {
    expect(getStudioModel('BMW', 'M4', 2021)?.id).toBe('bmw-m4-g82')
    expect(getStudioModel('BMW', 'M4', 2020)).toBeNull()
  })

  it('returns versioned asset paths so they can be cached forever', () => {
    expect(modelPath('bmw-m4-g82')).toMatch(/^\/models\/bmw-m4-g82\.glb\?v=[0-9a-f]{12}$/)
    expect(getStudioModel('BMW', 'M4', 2024)?.arPath).toMatch(/^\/models\/bmw-m4-g82\.ar\.glb\?v=[0-9a-f]{12}$/)
  })

  it('returns asset URLs on the CDN host when a base URL is set', () => {
    expect(assetUrl('/models/a.glb?v=1', 'https://cdn.example.com/')).toBe('https://cdn.example.com/models/a.glb?v=1')
    expect(assetUrl('/models/a.glb?v=1', '')).toBe('/models/a.glb?v=1')
  })

  it('throws for an unknown model id', () => {
    expect(() => modelPath('does-not-exist')).toThrow(/Unknown model id/)
  })

  it('lists credits for models and environments', () => {
    const titles = listCredits().map((c) => c.title)
    expect(titles).toContain('Studio Small 09')
    expect(titles).toContain('BMW M4 Competition M Package (G82)')
  })

  it('says what Decar changed in a model it modified', () => {
    const crv = listCredits().find((c) => c.title === 'Honda CR-V (6th gen)')
    expect(crv?.credit.changes).toMatch(/cabin/i)
  })

  it('returns the automatic match when no admin assignment exists', () => {
    expect(resolveStudioModel({ make: 'BMW', model: 'M4', year: 2024 }, null)?.id).toBe('bmw-m4-g82')
    expect(resolveStudioModel({ make: 'BMW', model: 'M4', year: 2015 }, null)).toBeNull()
  })

  it('returns the assigned model for any year, and nothing when assigned photos only', () => {
    expect(resolveStudioModel({ make: 'BMW', model: 'M4', year: 2015 }, { assetId: 'bmw-m4-g82' })?.id).toBe('bmw-m4-g82')
    expect(resolveStudioModel({ make: 'BMW', model: 'M4', year: 2024 }, { assetId: null })).toBeNull()
  })

  it('returns null for an assignment to a model without a studio config or an unknown id', () => {
    expect(resolveStudioModel({ make: 'Porsche', model: '911 GT3', year: 2024 }, { assetId: 'porsche-911-gt3' })).toBeNull()
    expect(resolveStudioModel({ make: 'BMW', model: 'M4', year: 2024 }, { assetId: 'nope' })).toBeNull()
  })

  it('lists only studio models', () => {
    // Generated cars (pnpm car:new) join this list, so check membership rather than the exact list
    const ids = listStudioModels().map((m) => m.id)
    expect(listStudioModels().every((m) => m.studio !== null)).toBe(true)
    expect(ids).toEqual(expect.arrayContaining(['bmw-m3-e30', 'bmw-m4-g82', 'honda-civic-fe', 'mazda-rx7-fd', 'nissan-skyline-c110', ...CURATED_ORIGINALS]))
  })

  it('returns a classic body only for its own years, never for a current car of the same name', () => {
    expect(getStudioModel('BMW', 'M3', 1988)?.id).toBe('bmw-m3-e30')
    expect(getStudioModel('BMW', 'M3', 2024)).toBeNull()
    expect(getStudioModel('Mazda', 'RX-7', 1995)?.id).toBe('mazda-rx7-fd')
    expect(getStudioModel('Nissan', 'Skyline GT-R', 1973)?.id).toBe('nissan-skyline-c110')
    expect(getStudioModel('Nissan', 'GT-R', 2024)).toBeNull()
  })

  it('returns the 11th-gen Civic for current catalog Civics, not for older ones', () => {
    expect(getStudioModel('HONDA', 'Civic', 2024)?.id).toBe('honda-civic-fe')
    expect(getStudioModel('Honda', 'Civic', 2021)).toBeNull()
  })

  it('returns which studio models are Decar originals', () => {
    const originals = listStudioModels().filter((m) => m.original).map((m) => m.id)
    expect(originals).toEqual(expect.arrayContaining(CURATED_ORIGINALS))
    expect(originals.every((id) => id.startsWith('decar-'))).toBe(true)
    expect(originals).not.toContain('bmw-m4-g82')
  })

  it('returns whether a model has separate brakes for caliper colours', () => {
    const withBrakes = listStudioModels().filter((m) => m.hasBrakes).map((m) => m.id)
    expect(withBrakes).toEqual(expect.arrayContaining(['bmw-m3-e30', 'bmw-m4-g82', 'nissan-skyline-c110', ...CURATED_ORIGINALS]))
    expect(withBrakes).not.toContain('honda-civic-fe')
  })
})

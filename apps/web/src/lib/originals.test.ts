import { describe, it, expect } from 'vitest'

import { listStudioModels } from './model-registry'
import { getOriginal, listOriginals } from './originals'

describe('originals', () => {
  it('returns every car Decar designed, each with its page content', () => {
    const designed = listStudioModels().filter((m) => m.original).map((m) => m.id).sort()
    expect(listOriginals().map((o) => o.model.id).sort()).toEqual(designed)
  })

  it('returns specs that agree with the 3D model', () => {
    for (const o of listOriginals()) {
      expect(o.specs.lengthMm / 1000).toBeCloseTo(o.model.studio!.lengthM, 2)
      expect(o.highlights.length).toBeGreaterThanOrEqual(3)
    }
  })

  it('returns null for a model that is not a Decar original', () => {
    expect(getOriginal('bmw-m4-g82')).toBeNull()
    expect(getOriginal('decar-x1')?.bodyType).toBe('SUV')
  })
})

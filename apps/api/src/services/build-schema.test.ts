import { describe, it, expect } from 'vitest'
import * as shared from '@decar/shared'
import { defaultStudioBuild } from '@decar/shared'

import * as local from './build-schema.js'
import { buildConfigSchema, createBuildSchema, updateBuildSchema } from './build-schema.js'

const studio = defaultStudioBuild('bmw-m4-g82', '#f1f1ef')
const classic = {
  name: 'Old build', baseBodyCategory: 'sedan', parts: { wheel: 'oem-5spoke' },
  paint: { bodyColor: 0x1a3a5c, finish: 'metallic', windowTint: 20 },
}

describe('buildConfigSchema', () => {
  it('accepts a stock Builder 2.0 config and a classic config', () => {
    expect(buildConfigSchema.safeParse(studio).success).toBe(true)
    expect(buildConfigSchema.safeParse(classic).success).toBe(true)
  })

  it('accepts wheels fitted from another studio model', () => {
    const config = { ...studio, wheels: { finish: 'bronze', source: 'bmw-m3-e30' } }
    expect(buildConfigSchema.safeParse(config).success).toBe(true)
  })

  it('rejects a wheel source that is not a model id', () => {
    for (const source of ['../m3', 'BMW M3', '', 'x'.repeat(65)]) {
      expect(buildConfigSchema.safeParse({ ...studio, wheels: { finish: 'oem', source } }).success).toBe(false)
    }
  })

  it('rejects values outside the offered options', () => {
    const bad = [
      { ...studio, paint: { ...studio.paint, finish: 'glitter' } },
      { ...studio, paint: { ...studio.paint, color: 'red' } },
      { ...studio, rideHeightMm: -200 },
      { ...studio, trackMm: 10.5 },
      { ...studio, glassTint: 95 },
      { ...studio, modelId: '../../etc' },
      { ...studio, extra: '<script>' },
    ]
    for (const config of bad) expect(buildConfigSchema.safeParse(config).success).toBe(false)
  })

  it('rejects an oversized classic config', () => {
    const parts = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`slot${i}`, 'x']))
    expect(buildConfigSchema.safeParse({ ...classic, parts }).success).toBe(false)
  })
})

describe('createBuildSchema / updateBuildSchema', () => {
  it('trims names and rejects blank or long ones', () => {
    expect(createBuildSchema.parse({ name: '  M4  ', config: studio }).name).toBe('M4')
    expect(createBuildSchema.safeParse({ name: '   ', config: studio }).success).toBe(false)
    expect(createBuildSchema.safeParse({ name: 'x'.repeat(49), config: studio }).success).toBe(false)
  })

  it('accepts small image thumbnails only', () => {
    expect(updateBuildSchema.safeParse({ thumbnail: 'data:image/webp;base64,AAAA' }).success).toBe(true)
    expect(updateBuildSchema.safeParse({ thumbnail: 'javascript:alert(1)' }).success).toBe(false)
    expect(updateBuildSchema.safeParse({ thumbnail: `data:image/png;base64,${'A'.repeat(200_001)}` }).success).toBe(false)
  })
})

describe('option lists', () => {
  it('returns the same values as @decar/shared, which the builder UI offers', () => {
    const keys = ['STUDIO_BUILD_VERSION', 'PAINT_FINISHES', 'WHEEL_FINISHES', 'LIGHT_TINTS', 'GLASS_TINT_RANGE', 'RIDE_HEIGHT_RANGE',
      'TRACK_RANGE', 'BUILD_NAME_MAX'] as const
    for (const k of keys) expect(local[k]).toEqual(shared[k])
    expect(local.HEX_COLOR_PATTERN.source).toBe(shared.HEX_COLOR_PATTERN.source)
    expect([...local.VEHICLE_CATEGORY_KEYS].sort()).toEqual(Object.keys(shared.VEHICLE_CATEGORIES).sort())
  })
})

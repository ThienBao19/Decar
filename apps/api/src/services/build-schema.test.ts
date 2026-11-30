import { describe, it, expect } from 'vitest'
import { defaultStudioBuild } from '@decar/shared'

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
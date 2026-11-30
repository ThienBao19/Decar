import { describe, it, expect } from 'vitest'

import { checkUpload, isKeyFor, newStorageKey } from './media-upload.js'

const MB = 1024 * 1024

describe('checkUpload', () => {
  it('returns the extension for an allowed image or model', () => {
    expect(checkUpload('EXTERIOR_IMAGE', 'image/webp', 2 * MB)).toEqual({ ok: true, ext: 'webp' })
    expect(checkUpload('EXTERIOR_3D', 'model/gltf-binary', 40 * MB)).toEqual({ ok: true, ext: 'glb' })
  })

  it('returns an error for a content type the media kind does not accept', () => {
    expect(checkUpload('EXTERIOR_IMAGE', 'image/svg+xml', MB)).toMatchObject({ ok: false })
    expect(checkUpload('ENGINE_3D', 'image/png', MB)).toMatchObject({ ok: false })
  })

  it('returns an error for empty or oversized files', () => {
    expect(checkUpload('INTERIOR_IMAGE', 'image/jpeg', 0)).toMatchObject({ ok: false, error: 'File is empty' })
    expect(checkUpload('INTERIOR_IMAGE', 'image/jpeg', 10 * MB + 1)).toMatchObject({ ok: false })
    expect(checkUpload('EXTERIOR_3D', 'model/gltf-binary', 50 * MB + 1)).toMatchObject({ ok: false })
  })
})

describe('newStorageKey and isKeyFor', () => {
  it('returns random keys under the vehicle and type, which isKeyFor accepts', () => {
    const key = newStorageKey('veh_1', 'EXTERIOR_IMAGE', 'jpg')
    expect(key).toMatch(/^vehicles\/veh_1\/exterior_image\/[0-9a-f-]{36}\.jpg$/)
    expect(newStorageKey('veh_1', 'EXTERIOR_IMAGE', 'jpg')).not.toBe(key)
    expect(isKeyFor(key, 'veh_1', 'EXTERIOR_IMAGE')).toBe(true)
  })

  it('returns false for another vehicle, another type, or a path escape', () => {
    const key = newStorageKey('veh_1', 'EXTERIOR_IMAGE', 'jpg')
    expect(isKeyFor(key, 'veh_2', 'EXTERIOR_IMAGE')).toBe(false)
    expect(isKeyFor(key, 'veh_1', 'ENGINE_IMAGE')).toBe(false)
    expect(isKeyFor('vehicles/veh_1/exterior_image/../../other/x.jpg', 'veh_1', 'EXTERIOR_IMAGE')).toBe(false)
  })
})
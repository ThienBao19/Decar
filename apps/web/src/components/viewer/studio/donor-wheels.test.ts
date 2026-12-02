import { describe, it, expect, vi } from 'vitest'
import * as THREE from 'three'

import { getModel } from '@/lib/model-registry'

import { loadWheelDonor, wheelDonor } from './donor-wheels'

describe('wheelDonor', () => {
  it('returns the studio model whose wheels are fitted', () => {
    expect(wheelDonor('bmw-m3-e30', 'nissan-skyline-c110')?.id).toBe('bmw-m3-e30')
  })

  it('returns null for the car own wheels, an unknown id or a model without a studio', () => {
    expect(wheelDonor(undefined, 'bmw-m4-g82')).toBeNull()
    expect(wheelDonor('bmw-m4-g82', 'bmw-m4-g82')).toBeNull()
    expect(wheelDonor('no-such-car', 'bmw-m4-g82')).toBeNull()
    expect(wheelDonor('porsche-911-gt3', 'bmw-m4-g82')).toBeNull()
  })
})

describe('loadWheelDonor', () => {
  it('loads each donor once and reuses it', async () => {
    const load = vi.fn().mockResolvedValue(new THREE.Group())
    const entry = getModel('mazda-rx7-fd')!
    const [a, b] = await Promise.all([loadWheelDonor(entry, load), loadWheelDonor(entry, load)])
    expect(a).toBe(b)
    expect(load).toHaveBeenCalledTimes(1)
    expect(load).toHaveBeenCalledWith(entry.path)
  })

  it('throws on a failed load and tries again next time', async () => {
    const entry = getModel('bmw-m3-e30')!
    const failing = vi.fn().mockRejectedValue(new Error('offline'))
    await expect(loadWheelDonor(entry, failing)).rejects.toThrow('offline')
    const working = vi.fn().mockResolvedValue(new THREE.Group())
    await expect(loadWheelDonor(entry, working)).resolves.toBeInstanceOf(THREE.Group)
  })
})

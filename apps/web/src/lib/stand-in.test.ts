import { describe, it, expect } from 'vitest'

import { getModel } from './model-registry'
import { MAX_LENGTH_CHANGE, STAND_IN_MODELS, factoryPresets, fitLength, resolveStandIn } from './stand-in'

const CAR = ['Passenger Car']

describe('resolveStandIn', () => {
  it('returns the Decar original of the same body style', () => {
    expect(resolveStandIn({ make: 'TOYOTA', model: 'Camry' }, CAR)?.model.id).toBe('decar-s1')
    expect(resolveStandIn({ make: 'FORD', model: 'F-150' }, ['Truck'])?.model.id).toBe('decar-p1')
    expect(resolveStandIn({ make: 'HONDA', model: 'Odyssey' })?.style).toBe('van')
  })

  it('returns null for bodies with no stand-in', () => {
    expect(resolveStandIn({ make: 'HONDA', model: 'CBR600RR' }, ['Motorcycle'])).toBeNull()
    expect(resolveStandIn({ make: 'VOLVO TRUCK', model: 'VNL' }, ['Truck'])).toBeNull()
  })

  it('returns every stand-in model as a studio model in the registry', () => {
    for (const id of Object.values(STAND_IN_MODELS)) expect(getModel(id)?.studio).toBeTruthy()
  })

  it('creates a sized, repainted copy without changing the registry entry', () => {
    const colors = [
      { name: 'Ice', hexCode: '#e0e4e8', isPrimary: false },
      { name: 'Ruby', hexCode: '#8a1020', isPrimary: true },
    ]
    const s = resolveStandIn({ make: 'TOYOTA', model: 'Camry', exterior: { lengthMm: 4915, colors } }, CAR)!
    expect(s.model.studio!.lengthM).toBeCloseTo(4.915)
    expect(s.model.studio!.paint!.presets.map((p) => p.name)).toEqual(['Ruby', 'Ice'])
    expect(s.initialPaint).toBe('#8a1020')
    expect(getModel('decar-s1')!.studio!.lengthM).toBeCloseTo(4.82)
  })

  it('keeps the stock presets and no initial paint when the car has no colours', () => {
    const s = resolveStandIn({ make: 'TOYOTA', model: 'Camry', exterior: null }, CAR)!
    expect(s.initialPaint).toBeNull()
    expect(s.model.studio!.paint).toEqual(getModel('decar-s1')!.studio!.paint)
  })
})

describe('fitLength', () => {
  it('returns the base length when the real length is unknown', () => {
    expect(fitLength(4.8, null)).toBe(4.8)
    expect(fitLength(4.8, 0)).toBe(4.8)
  })

  it('clamps the real length to the allowed change', () => {
    expect(fitLength(4.8, 9000)).toBeCloseTo(4.8 * (1 + MAX_LENGTH_CHANGE))
    expect(fitLength(4.8, 2000)).toBeCloseTo(4.8 * (1 - MAX_LENGTH_CHANGE))
  })
})

describe('factoryPresets', () => {
  it('drops colours without a valid hex code', () => {
    expect(factoryPresets([{ name: 'Bad', hexCode: 'red', isPrimary: true }])).toEqual([])
  })
})

import { describe, it, expect } from 'vitest'

import vpicData from '@/data/vpic-types.json'
import { classifyBodyStyle, hasPassengerBody, vpicKey, type VpicType } from './body-style'

const CAR: VpicType[] = ['Passenger Car']
const MPV: VpicType[] = ['Multipurpose Passenger Vehicle (MPV)']
const TRUCK: VpicType[] = ['Truck']

describe('classifyBodyStyle', () => {
  it('returns the vPIC default when no name rule matches', () => {
    expect(classifyBodyStyle('TOYOTA', 'Camry', CAR)).toBe('sedan')
    expect(classifyBodyStyle('HONDA', 'CR-V', MPV)).toBe('suv')
    expect(classifyBodyStyle('VOLVO TRUCK', 'VNL', TRUCK)).toBe('heavy-truck')
  })

  it('prefers a name rule over the coarse vPIC type', () => {
    expect(classifyBodyStyle('FORD', 'Mustang', CAR)).toBe('coupe')
    expect(classifyBodyStyle('HONDA', 'Odyssey', MPV)).toBe('van')
    expect(classifyBodyStyle('FORD', 'F-150', TRUCK)).toBe('pickup')
    expect(classifyBodyStyle('VOLKSWAGEN', 'Golf GTI', CAR)).toBe('hatchback')
  })

  it('uses the longest matching name', () => {
    expect(classifyBodyStyle('FORD', 'Mustang Mach-E', CAR)).toBe('suv')
    expect(classifyBodyStyle('FERRARI', 'Purosangue', MPV)).toBe('suv')
    expect(classifyBodyStyle('FERRARI', 'Roma', CAR)).toBe('coupe')
    expect(classifyBodyStyle('HONDA', 'Civic Type R', CAR)).toBe('hatchback')
    expect(classifyBodyStyle('HONDA', 'Civic', CAR)).toBe('sedan')
  })

  it('matches names from the start of the make only', () => {
    expect(classifyBodyStyle('MONARCH-MCLAREN', 'Luggage Trailer', ['Trailer'])).toBe('trailer')
    expect(classifyBodyStyle('MCLAREN', '750S', CAR)).toBe('coupe')
  })

  it('classifies models vPIC no longer lists by name or model code', () => {
    expect(classifyBodyStyle('Mercedes-Benz', 'GLK-Class')).toBe('suv')
    expect(classifyBodyStyle('Cadillac', 'Seville')).toBe('sedan')
    expect(classifyBodyStyle('HONDA', 'CBR600F')).toBe('motorcycle')
    expect(classifyBodyStyle('HONDA', 'Rancher')).toBe('offroad')
    expect(classifyBodyStyle('MERCEDES-BENZ', 'L1319')).toBe('heavy-truck')
    expect(classifyBodyStyle('CHEVROLET', '4500HD', ['Incomplete Vehicle'])).toBe('heavy-truck')
  })

  it('picks the highest-priority vPIC type and falls back to other', () => {
    expect(classifyBodyStyle('ACME', 'Hauler', ['Incomplete Vehicle', 'Truck'])).toBe('heavy-truck')
    expect(classifyBodyStyle('ACME', 'Chassis', ['Incomplete Vehicle'])).toBe('other')
    expect(classifyBodyStyle('ACME', 'Mystery')).toBe('other')
  })
})

describe('hasPassengerBody', () => {
  it('returns true only for light vehicles a Decar body can stand in for', () => {
    expect(['sedan', 'suv', 'pickup', 'van'].every((s) => hasPassengerBody(s as never))).toBe(true)
    expect(['motorcycle', 'heavy-truck', 'bus', 'trailer', 'other'].some((s) => hasPassengerBody(s as never))).toBe(false)
  })
})

describe('vpic-types.json', () => {
  it('uses vpicKey keys and known vPIC types', () => {
    const known = new Set<string>([
      'Passenger Car', 'Multipurpose Passenger Vehicle (MPV)', 'Truck', 'Bus', 'Motorcycle', 'Trailer',
      'Off Road Vehicle', 'Low Speed Vehicle (LSV)', 'Incomplete Vehicle',
    ])
    const entries = Object.entries(vpicData.types as Record<string, string[]>)
    expect(entries.length).toBeGreaterThan(100)
    for (const [key, types] of entries) {
      const [make = '', model = ''] = key.split('|')
      expect(key).toBe(vpicKey(make, model))
      expect(types.every((t) => known.has(t))).toBe(true)
    }
  })
})

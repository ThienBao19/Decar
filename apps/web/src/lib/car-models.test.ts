import { beforeEach, describe, expect, it, vi } from 'vitest'

const nhtsa = vi.hoisted(() => ({ getModelsForMakeYear: vi.fn(), getModelsForMake: vi.fn() }))
vi.mock('./nhtsa', () => nhtsa)

import { getCarModels, isCarModel, matchesCarMake } from './car-models'

const model = (Make_Name: string, Model_Name: string, Model_ID = 1) => ({
  Make_ID: 1, Make_Name, Model_ID, Model_Name,
})

describe('matchesCarMake', () => {
  it('returns true for a brand or part of one, in any case', () => {
    expect(matchesCarMake('ford')).toBe(true)
    expect(matchesCarMake('Mercedes')).toBe(true)
  })

  it('returns false for makes that are not car brands and for blanks', () => {
    expect(matchesCarMake('Volvo Truck')).toBe(false)
    expect(matchesCarMake('Affordable Trailers')).toBe(false)
    expect(matchesCarMake('  ')).toBe(false)
  })
})

describe('isCarModel', () => {
  it.each([
    ['FORD', 'F-150'], ['FORD', 'F-600'], ['FORD', 'Transit'], ['FORD', 'GT'], ['FORD', 'Mustang GTD'], ['RAM', '3500'],
    ['TESLA', 'Cybertruck'], ['HYUNDAI', 'Santa Cruz'], ['VOLVO', 'V60'],
    ['CHEVROLET', 'Silverado HD'], ['MERCEDES-BENZ', 'Sprinter'], ['ISUZU', 'Rodeo'],
  ])('returns true for %s %s', (make, name) => {
    expect(isCarModel(model(make, name))).toBe(true)
  })

  it.each([
    ['STANFORD CUSTOMS', 'Classic Sedan'], ['VOLVO TRUCK', 'VNL'], ['VOLVO', 'Cab Over Engine HT'],
    ['VOLVO', 'VT'], ['FORD', 'F-750'], ['FORD', 'LT9513'], ['FORD', 'Motorhome Chassis'],
    ['TESLA', 'Semi'], ['HYUNDAI', 'Xcient'], ['MERCEDES-BENZ', 'L1113'],
    ['CHEVROLET', 'Bolt Incomplete'], ['ISUZU', 'NPR/NPR-HD'],
    ['FORD', "'34"], ['FORD', 'GT MKII'],
  ])('returns false for %s %s', (make, name) => {
    expect(isCarModel(model(make, name))).toBe(false)
  })
})

describe('getCarModels', () => {
  beforeEach(() => vi.clearAllMocks())

  it('calls vPIC once per car type and returns a model of two types once', async () => {
    const transit = model('FORD', 'Transit', 7)
    nhtsa.getModelsForMakeYear.mockImplementation((_make, _year, type) =>
      Promise.resolve(type === 'car' ? [model('FORD', 'Mustang', 5)] : [transit]))
    const models = await getCarModels('Ford', 2025)
    expect(nhtsa.getModelsForMakeYear.mock.calls.map((c) => c[2])).toEqual(['car', 'mpv', 'truck'])
    expect(models.map((m) => m.Model_Name)).toEqual(['Mustang', 'Transit'])
  })

  it('calls nothing for a make that is not a car brand', async () => {
    expect(await getCarModels('Trailers', 2025)).toEqual([])
    expect(nhtsa.getModelsForMakeYear).not.toHaveBeenCalled()
  })

  it('returns only car brands from the all-years list', async () => {
    nhtsa.getModelsForMake.mockResolvedValue([model('FORD', 'Focus', 1), model('STANFORD CUSTOMS', 'Malibu', 2)])
    expect((await getCarModels('ford')).map((m) => m.Model_Name)).toEqual(['Focus'])
  })
})

import { describe, it, expect, vi, beforeEach } from 'vitest'

const prisma = vi.hoisted(() => ({
  vehicle: {
    findMany: vi.fn(),
    count: vi.fn(),
    upsert: vi.fn(),
  },
}))
const nhtsa = vi.hoisted(() => ({
  getAllMakes: vi.fn(),
  getModelsForMakeYear: vi.fn(),
  getModelsForMake: vi.fn(),
}))

vi.mock('./prisma', () => ({ prisma }))
vi.mock('./nhtsa', () => nhtsa)

import { catalogMake, nhtsaSearchYear, searchVehicles } from './vehicle-cache'

const NOW = new Date('2026-12-14T00:00:00Z')
const LYRIQ = { Make_ID: 1, Make_Name: 'Cadillac', Model_ID: 2, Model_Name: 'Lyriq' }

describe('nhtsaSearchYear', () => {
  it('returns this year when no year is given', () => {
    expect(nhtsaSearchYear(undefined, NOW)).toBe(2026)
  })

  it('returns a requested year inside the range', () => {
    expect(nhtsaSearchYear(2024, NOW)).toBe(2024)
    expect(nhtsaSearchYear(2027, NOW)).toBe(2027)
  })

  it('returns null for years outside the range or not whole', () => {
    expect(nhtsaSearchYear(1900, NOW)).toBeNull()
    expect(nhtsaSearchYear(2030, NOW)).toBeNull()
    expect(nhtsaSearchYear(Number.NaN, NOW)).toBeNull()
  })
})

describe('catalogMake', () => {
  it('returns the make in upper case like the catalogue', () => {
    expect(catalogMake(' Mercedes-Benz ')).toBe('MERCEDES-BENZ')
  })
})

describe('searchVehicles from NHTSA', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prisma.vehicle.findMany.mockResolvedValue([])
    prisma.vehicle.count.mockResolvedValue(0)
    prisma.vehicle.upsert.mockResolvedValue({})
    nhtsa.getModelsForMakeYear.mockResolvedValue([LYRIQ])
  })

  it('calls the model-year list, never the all-years list, when no year is given', async () => {
    const result = await searchVehicles({ make: 'Cadillac' })
    const year = new Date().getFullYear()
    expect(nhtsa.getModelsForMakeYear).toHaveBeenCalledWith('Cadillac', year, 'car')
    expect(nhtsa.getModelsForMake).not.toHaveBeenCalled()
    expect(result.data[0]).toMatchObject({ make: 'CADILLAC', model: 'Lyriq', year })
  })

  it('caches models with the upper-case make and the looked-up year', async () => {
    await searchVehicles({ make: 'Cadillac', year: 2025 })
    await vi.waitFor(() => expect(prisma.vehicle.upsert).toHaveBeenCalled())
    expect(prisma.vehicle.upsert.mock.calls[0]![0].create).toMatchObject({ make: 'CADILLAC', year: 2025 })
  })

  it('returns and caches no model of a make that only contains the searched name', async () => {
    const mustang = { Make_ID: 460, Make_Name: 'FORD', Model_ID: 1781, Model_Name: 'Mustang' }
    const restomod = { Make_ID: 9, Make_Name: 'STANFORD CUSTOMS', Model_ID: 3, Model_Name: 'Classic Sedan' }
    nhtsa.getModelsForMakeYear.mockResolvedValue([mustang, restomod])
    const result = await searchVehicles({ make: 'ford', year: 2025 })
    await vi.waitFor(() => expect(prisma.vehicle.upsert).toHaveBeenCalled())
    expect(result.data.map((v) => v.make)).toEqual(['FORD'])
    expect(result.total).toBe(1)
    expect(prisma.vehicle.upsert).toHaveBeenCalledTimes(1)
  })

  it('returns nothing when NHTSA refuses the lookup', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    nhtsa.getModelsForMakeYear.mockRejectedValue(new Error('NHTSA API 403: Forbidden'))
    const result = await searchVehicles({ make: 'Cadillac', year: 2025 })
    expect(result).toMatchObject({ data: [], total: 0 })
    expect(log).toHaveBeenCalled()
    log.mockRestore()
  })

  it('returns nothing and caches nothing for a year outside the range', async () => {
    const result = await searchVehicles({ make: 'Cadillac', year: 1900 })
    expect(result).toEqual({ data: [], total: 0, fromNHTSA: false })
    expect(nhtsa.getModelsForMakeYear).not.toHaveBeenCalled()
    expect(prisma.vehicle.upsert).not.toHaveBeenCalled()
  })
})

/**
 * Car-only view of NHTSA vPIC model lists.
 *
 * vPIC matches makes by partial name ("ford" also returns "Stanford Customs") and lists
 * motorcycles, trailers, buses and heavy trucks, so a raw list must never reach the catalogue.
 */

import { getModelsForMake, getModelsForMakeYear, type NHTSAModel, type VpicVehicleType } from './nhtsa'

// Pickups and vans are 'truck' in vPIC; most SUVs are 'mpv'
const CAR_TYPES: readonly VpicVehicleType[] = ['car', 'mpv', 'truck']

// Car brands as vPIC spells them. A make that is not here is never looked up or cached.
const CAR_MAKES: readonly string[] = [
  'ACURA', 'ALFA ROMEO', 'ASTON MARTIN', 'AUDI', 'BENTLEY', 'BMW', 'BUGATTI', 'BUICK',
  'CADILLAC', 'CHEVROLET', 'CHRYSLER', 'DAEWOO', 'DODGE', 'EAGLE', 'FERRARI', 'FIAT',
  'FISKER', 'FORD', 'GENESIS', 'GEO', 'GMC', 'HONDA', 'HUMMER', 'HYUNDAI', 'INEOS',
  'INFINITI', 'ISUZU', 'JAGUAR', 'JEEP', 'KIA', 'KOENIGSEGG', 'LAMBORGHINI', 'LAND ROVER',
  'LEXUS', 'LINCOLN', 'LOTUS', 'LUCID', 'MASERATI', 'MAYBACH', 'MAZDA', 'MCLAREN',
  'MERCEDES-BENZ', 'MERCURY', 'MINI', 'MITSUBISHI', 'NISSAN', 'OLDSMOBILE', 'PAGANI',
  'PEUGEOT', 'PLYMOUTH', 'POLESTAR', 'PONTIAC', 'PORSCHE', 'RAM', 'RENAULT', 'RIVIAN',
  'ROLLS-ROYCE', 'SAAB', 'SATURN', 'SMART', 'SUBARU', 'SUZUKI', 'TESLA', 'TOYOTA',
  'VINFAST', 'VOLKSWAGEN', 'VOLVO',
]

// Bare chassis and motorhome bases, whatever the brand
const CHASSIS = /\bchassis\b|\bincomplete\b|^recreational vehicle$/i

// Heavy trucks that vPIC files under the same 'truck' type as pickups
const HEAVY_TRUCKS: Readonly<Record<string, RegExp>> = {
  CHEVROLET: /^(C[5-7]|S6|P - Series)$/i,
  FORD: /^(F-(590|650|700|750|800)|[A-Z]{1,5}\d{3,4})$/i,
  HYUNDAI: /^Xcient$/i,
  ISUZU: /^(N[PQ]R|F[RST]R|F\d|T\dF|H-Series)/i,
  'MERCEDES-BENZ': /^LP?S?\d{4}$/i,
  TESLA: /^Semi$/i,
  VOLVO: /^(Cab (Over|Behind) Engine|F\d+ w\/|V[ST]$)/i,
}

// Restomods and track-only builds that vPIC files as passenger cars of the brand
const SPECIAL_BUILDS: Readonly<Record<string, RegExp>> = {
  FORD: /^('34|GT MKII)$/i,
}

const normalizeMake = (name: string): string => name.trim().toUpperCase()

// Whether a searched make can match a car brand; vPIC and the catalogue both match partly
export function matchesCarMake(query: string): boolean {
  const q = normalizeMake(query)
  return q !== '' && CAR_MAKES.some((make) => make.includes(q))
}

export function isCarModel(model: Pick<NHTSAModel, 'Make_Name' | 'Model_Name'>): boolean {
  const make = normalizeMake(model.Make_Name)
  const name = model.Model_Name.trim()
  if (!CAR_MAKES.includes(make) || CHASSIS.test(name)) return false
  return ![HEAVY_TRUCKS[make], SPECIAL_BUILDS[make]].some((pattern) => pattern?.test(name))
}

// A model sold in several types (a Transit is an MPV and a truck) is listed once per type
function uniqueModels(models: NHTSAModel[]): NHTSAModel[] {
  return [...new Map(models.map((m) => [`${m.Make_ID}-${m.Model_ID}`, m])).values()]
}

// Cars, SUVs, pickups and vans of a make; every year when no year is given
export async function getCarModels(make: string, year?: number): Promise<NHTSAModel[]> {
  if (!matchesCarMake(make)) return []
  // vPIC filters by type only together with a year, so the all-years list keeps motorcycles
  const lists = year
    ? await Promise.all(CAR_TYPES.map((type) => getModelsForMakeYear(make, year, type)))
    : [await getModelsForMake(make)]
  return uniqueModels(lists.flat().filter(isCarModel))
}

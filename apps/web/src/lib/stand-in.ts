// Stand-in 3D bodies: a catalogue car with no model of its own is shown as the Decar original
// of the same body style, sized to the car's real length and painted in its factory colours.
// The page labels it as a simulation, never as a model of the real car.
import vpicData from '@/data/vpic-types.json'

import { classifyBodyStyle, hasPassengerBody, vpicKey, type BodyStyle } from './body-style'
import { getModel, type ModelEntry, type PaintPreset } from './model-registry'

export const STAND_IN_MODELS: Partial<Record<BodyStyle, string>> = {
  sedan: 'decar-s1',
  coupe: 'decar-c1',
  hatchback: 'decar-h1',
  wagon: 'decar-w1',
  suv: 'decar-x1',
  van: 'decar-v1',
  pickup: 'decar-p1',
}

// Real length only nudges the stand-in: past this the proportions would no longer read right
export const MAX_LENGTH_CHANGE = 0.15
const MM_PER_M = 1000
const HEX = /^#[0-9a-f]{6}$/i

interface StandInColor {
  name: string
  hexCode: string
  isPrimary: boolean
}

export interface StandInVehicle {
  make: string
  model: string
  exterior?: { lengthMm?: number | null; colors?: StandInColor[] } | null
}

export interface StandIn {
  model: ModelEntry
  style: BodyStyle
  initialPaint: string | null
}

const VPIC_TYPES = (vpicData as { types: Record<string, string[]> }).types

export function lookupVpicTypes(make: string, model: string): string[] {
  return VPIC_TYPES[vpicKey(make, model)] ?? []
}

export function fitLength(baseM: number, realMm: number | null | undefined): number {
  if (!realMm || realMm <= 0) return baseM
  const lo = baseM * (1 - MAX_LENGTH_CHANGE)
  const hi = baseM * (1 + MAX_LENGTH_CHANGE)
  return Math.min(hi, Math.max(lo, realMm / MM_PER_M))
}

// The car's own colours, primary first; invalid hex codes are dropped
export function factoryPresets(colors: readonly StandInColor[] = []): PaintPreset[] {
  const valid = colors.filter((c) => HEX.test(c.hexCode))
  const ordered = [...valid.filter((c) => c.isPrimary), ...valid.filter((c) => !c.isPrimary)]
  return ordered.map((c) => ({ name: c.name, hex: c.hexCode }))
}

export function resolveStandIn(
  vehicle: StandInVehicle,
  vpicTypes: readonly string[] = lookupVpicTypes(vehicle.make, vehicle.model),
): StandIn | null {
  const style = classifyBodyStyle(vehicle.make, vehicle.model, vpicTypes)
  if (!hasPassengerBody(style)) return null
  const id = STAND_IN_MODELS[style]
  const base = id ? getModel(id) : null
  if (!base?.studio) return null
  const presets = factoryPresets(vehicle.exterior?.colors)
  const lengthM = fitLength(base.studio.lengthM, vehicle.exterior?.lengthMm)
  const studio = base.studio.paint && presets.length
    ? { ...base.studio, lengthM, paint: { ...base.studio.paint, presets } }
    : { ...base.studio, lengthM }
  return { model: { ...base, studio }, style, initialPaint: presets[0]?.hex ?? null }
}

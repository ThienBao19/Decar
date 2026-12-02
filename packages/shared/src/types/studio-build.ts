// Builder 2.0: a build on a realistic studio model (assets/models/<id> with a studio config).
// The option lists are the single source of truth: the API validates against them and the
// web UI renders them. Version 1 builds are the procedural "classic" builder's BuildConfig.

export const STUDIO_BUILD_VERSION = 2

export const PAINT_FINISHES = ['gloss', 'metallic', 'pearl', 'satin', 'matte', 'chrome'] as const
export type StudioPaintFinish = (typeof PAINT_FINISHES)[number]

export const WHEEL_FINISHES = ['oem', 'gloss-black', 'satin-black', 'silver', 'gunmetal', 'bronze', 'chrome'] as const
export type StudioWheelFinish = (typeof WHEEL_FINISHES)[number]

export const LIGHT_TINTS = ['oem', 'warm', 'cool', 'yellow'] as const
export type StudioLightTint = (typeof LIGHT_TINTS)[number]

// Percent of light the windows block; 0 is clear
export const GLASS_TINT_RANGE = { min: 0, max: 80 } as const
// Body height relative to stock, millimetres
export const RIDE_HEIGHT_RANGE = { min: -50, max: 30 } as const
// Extra track per side, millimetres (wheel spacers)
export const TRACK_RANGE = { min: 0, max: 40 } as const

export const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i
export const BUILD_NAME_MAX = 48

export interface StudioBuildConfig {
  version: typeof STUDIO_BUILD_VERSION
  name: string
  // Asset id of a studio model, e.g. "bmw-m4-g82"
  modelId: string
  paint: { color: string; finish: StudioPaintFinish; livery: boolean }
  // source: id of another studio model whose wheels are fitted (the wheel library);
  // absent means the car's own wheels
  wheels: { finish: StudioWheelFinish; source?: string }
  calipers: string
  glassTint: number
  lights: StudioLightTint
  rideHeightMm: number
  trackMm: number
}

export const isStudioBuild = (config: unknown): config is StudioBuildConfig =>
  typeof config === 'object' && config !== null && (config as { version?: unknown }).version === STUDIO_BUILD_VERSION

// Stock look of a model: what the builder starts from and "Reset" returns to
export function defaultStudioBuild(modelId: string, paintColor: string): StudioBuildConfig {
  return {
    version: STUDIO_BUILD_VERSION,
    name: 'My Build',
    modelId,
    paint: { color: paintColor, finish: 'metallic', livery: true },
    wheels: { finish: 'oem' },
    calipers: '#6e4f30',
    glassTint: 35,
    lights: 'oem',
    rideHeightMm: 0,
    trackMm: 0,
  }
}
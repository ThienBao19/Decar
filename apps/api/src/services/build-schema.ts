import { z } from 'zod'

// @decar/shared ships TypeScript source only, which the deployed API cannot load at runtime
// (type imports are fine, they vanish on compile). These copies of its option lists are
// checked against it in build-schema.test.ts, so the two cannot drift apart.
export const STUDIO_BUILD_VERSION = 2
export const PAINT_FINISHES = ['gloss', 'metallic', 'pearl', 'satin', 'matte', 'chrome'] as const
export const WHEEL_FINISHES = ['oem', 'gloss-black', 'satin-black', 'silver', 'gunmetal', 'bronze', 'chrome'] as const
export const LIGHT_TINTS = ['oem', 'warm', 'cool', 'yellow'] as const
export const GLASS_TINT_RANGE = { min: 0, max: 80 } as const
export const RIDE_HEIGHT_RANGE = { min: -50, max: 30 } as const
export const TRACK_RANGE = { min: 0, max: 40 } as const
export const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i
export const BUILD_NAME_MAX = 48
export const VEHICLE_CATEGORY_KEYS = ['sedan', 'suv', 'sports', 'muscle', 'truck', 'electric'] as const

// Saved build configs are rendered for anyone a build is shared with, so every field is
// checked against the same option lists the builder offers

const hex = z.string().regex(HEX_COLOR_PATTERN)
const name = z.string().trim().min(1).max(BUILD_NAME_MAX)
const range = (r: { min: number; max: number }) => z.number().int().min(r.min).max(r.max)
// Asset id of a studio model, kebab-case
const modelId = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(64)

const studioBuild = z.object({
  version: z.literal(STUDIO_BUILD_VERSION),
  name,
  modelId,
  paint: z.object({ color: hex, finish: z.enum(PAINT_FINISHES), livery: z.boolean() }).strict(),
  // source: another studio model whose wheels are fitted; absent means the car's own
  wheels: z.object({ finish: z.enum(WHEEL_FINISHES), source: modelId.optional() }).strict(),
  calipers: hex,
  glassTint: range(GLASS_TINT_RANGE),
  lights: z.enum(LIGHT_TINTS),
  rideHeightMm: range(RIDE_HEIGHT_RANGE),
  trackMm: range(TRACK_RANGE),
}).strict()

// The classic builder's shape, bounded: part ids are short catalogue keys
const partId = z.string().max(64)
const classicBuild = z.object({
  name,
  baseBodyCategory: z.enum(VEHICLE_CATEGORY_KEYS),
  parts: z.record(z.string().max(32), partId).refine((p) => Object.keys(p).length <= 16),
  paint: z.object({
    bodyColor: z.number().int().min(0).max(0xffffff),
    finish: z.string().max(16),
    roofColor: z.number().int().min(0).max(0xffffff).optional(),
    wrapType: z.string().max(32).nullable().optional(),
    windowTint: z.number().int().min(0).max(100),
  }),
})

export const buildConfigSchema = z.union([studioBuild, classicBuild])

// Small preview image only; the builder does not upload large files through this route
export const thumbnailSchema = z.string().max(200_000).regex(/^(data:image\/(png|jpeg|webp);base64,|https:\/\/)/)

export const createBuildSchema = z.object({
  name,
  config: buildConfigSchema,
  thumbnail: thumbnailSchema.optional(),
})

export const updateBuildSchema = z.object({
  name: name.optional(),
  config: buildConfigSchema.optional(),
  thumbnail: thumbnailSchema.optional(),
  isPublic: z.boolean().optional(),
})
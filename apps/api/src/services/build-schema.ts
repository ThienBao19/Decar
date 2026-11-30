import { z } from 'zod'
import {
  BUILD_NAME_MAX, GLASS_TINT_RANGE, HEX_COLOR_PATTERN, LIGHT_TINTS, PAINT_FINISHES, RIDE_HEIGHT_RANGE, STUDIO_BUILD_VERSION,
  TRACK_RANGE, WHEEL_FINISHES, VEHICLE_CATEGORIES,
} from '@decar/shared'

// Saved build configs are rendered for anyone a build is shared with, so every field is
// checked against the same option lists the builder offers

const hex = z.string().regex(HEX_COLOR_PATTERN)
const name = z.string().trim().min(1).max(BUILD_NAME_MAX)
const range = (r: { min: number; max: number }) => z.number().int().min(r.min).max(r.max)

const studioBuild = z.object({
  version: z.literal(STUDIO_BUILD_VERSION),
  name,
  modelId: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(64),
  paint: z.object({ color: hex, finish: z.enum(PAINT_FINISHES), livery: z.boolean() }).strict(),
  wheels: z.object({ finish: z.enum(WHEEL_FINISHES) }).strict(),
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
  baseBodyCategory: z.enum(Object.keys(VEHICLE_CATEGORIES) as [string, ...string[]]),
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
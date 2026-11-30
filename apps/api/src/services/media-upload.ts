import { randomUUID } from 'crypto'
import type { MediaType } from '@decar/shared'

// What an admin may upload, per media type. Files go straight from the browser to storage
// through a presigned PUT, so these limits are enforced twice: signed into the URL
// (content type and length) and checked again on the stored object before it is recorded.

const MB = 1024 * 1024

interface Rule {
  contentTypes: Record<string, string>
  maxBytes: number
}

const IMAGE: Rule = {
  contentTypes: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' },
  maxBytes: 10 * MB,
}
const MODEL: Rule = { contentTypes: { 'model/gltf-binary': 'glb' }, maxBytes: 50 * MB }

export const UPLOAD_RULES: Record<MediaType, Rule> = {
  EXTERIOR_IMAGE: IMAGE,
  INTERIOR_IMAGE: IMAGE,
  ENGINE_IMAGE: IMAGE,
  EXTERIOR_3D: MODEL,
  INTERIOR_3D: MODEL,
  ENGINE_3D: MODEL,
}

export const MEDIA_TYPES = Object.keys(UPLOAD_RULES) as MediaType[]

export type UploadCheck = { ok: true; ext: string } | { ok: false; error: string }

export function checkUpload(type: MediaType, contentType: string, size: number): UploadCheck {
  const rule = UPLOAD_RULES[type]
  const ext = rule.contentTypes[contentType]
  if (!ext) return { ok: false, error: `${type} accepts ${Object.keys(rule.contentTypes).join(', ')}` }
  if (!Number.isInteger(size) || size <= 0) return { ok: false, error: 'File is empty' }
  if (size > rule.maxBytes) return { ok: false, error: `${type} files must be at most ${rule.maxBytes / MB} MB` }
  return { ok: true, ext }
}

export function mediaPrefix(vehicleId: string, type: MediaType): string {
  return `vehicles/${vehicleId}/${type.toLowerCase()}/`
}

// Random names: no user-supplied text in keys, and re-uploads never overwrite
export function newStorageKey(vehicleId: string, type: MediaType, ext: string): string {
  return `${mediaPrefix(vehicleId, type)}${randomUUID()}.${ext}`
}

// A confirm request may only record an object under its own vehicle and type
export function isKeyFor(storageKey: string, vehicleId: string, type: MediaType): boolean {
  const prefix = mediaPrefix(vehicleId, type)
  return storageKey.startsWith(prefix) && /^[0-9a-f-]{36}\.[a-z]+$/.test(storageKey.slice(prefix.length))
}
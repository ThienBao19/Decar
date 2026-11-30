import type { SignedMediaResponse } from '@decar/shared'

import { apiClient } from './api-client'

type GalleryItem = { url: string; label: string }

const GALLERY_TYPES = [
  { type: 'EXTERIOR_IMAGE', label: 'Photo' },
  { type: 'INTERIOR_IMAGE', label: 'Interior' },
] as const

// Signed URLs expire after 15 minutes, so never cache these responses
async function fetchSigned(vehicleId: string, type: string): Promise<SignedMediaResponse[]> {
  const res = await apiClient.getRaw(`/vehicles/${encodeURIComponent(vehicleId)}/media?type=${type}`)
  if (!res.ok) throw new Error(`media ${type}: API ${res.status}`)
  return ((await res.json()) as { data: SignedMediaResponse[] }).data
}

// Photos an admin uploaded for this vehicle, in their set order. A storage or API problem
// must not break the page: the gallery falls back to the stock renders
export async function getUploadedGalleryImages(vehicleId: string): Promise<GalleryItem[]> {
  try {
    const groups = await Promise.all(GALLERY_TYPES.map((g) => fetchSigned(vehicleId, g.type)))
    return groups.flatMap((items, i) => items.map((m, n) => ({ url: m.url, label: `${GALLERY_TYPES[i]!.label} ${n + 1}` })))
  } catch (err) {
    console.warn('[vehicle-media] uploaded photos unavailable', err)
    return []
  }
}
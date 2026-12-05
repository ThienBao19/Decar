import type { MetadataRoute } from 'next'

import { prisma } from '@/lib/prisma'
import { SITE_URL } from '@/lib/site-url'

export const revalidate = 86400

// Sitemaps are capped at 50k URLs; the catalogue is far below this
const MAX_VEHICLES = 5000

const STATIC_PAGES: { path: string; priority: number }[] = [
  { path: '', priority: 1 },
  { path: '/vehicles', priority: 0.9 },
  { path: '/originals', priority: 0.8 },
  { path: '/builder', priority: 0.7 },
  { path: '/pricing', priority: 0.6 },
  { path: '/credits', priority: 0.3 },
  { path: '/terms', priority: 0.2 },
  { path: '/privacy', priority: 0.2 },
]

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = STATIC_PAGES.map(({ path, priority }) => ({
    url: `${SITE_URL}${path}`,
    changeFrequency: 'weekly',
    priority,
  }))
  try {
    const vehicles = await prisma.vehicle.findMany({
      select: { id: true, updatedAt: true },
      orderBy: [{ year: 'desc' }, { make: 'asc' }, { model: 'asc' }],
      take: MAX_VEHICLES,
    })
    return [
      ...pages,
      ...vehicles.map((v) => ({
        url: `${SITE_URL}/vehicles/${v.id}`,
        lastModified: v.updatedAt,
        changeFrequency: 'monthly' as const,
        priority: 0.5,
      })),
    ]
  } catch (err) {
    // Still serve the static pages if the database is unreachable
    const reason = err instanceof Error ? err.message.trim().split('\n').pop() : String(err)
    console.error('[sitemap] vehicle query failed:', reason)
    return pages
  }
}

import { describe, it, expect, vi, beforeEach } from 'vitest'

const findMany = vi.fn()
vi.mock('@/lib/prisma', () => ({ prisma: { vehicle: { findMany } } }))
vi.mock('@/lib/site-url', () => ({ SITE_URL: 'https://example.com' }))

const { default: sitemap } = await import('./sitemap')

describe('sitemap', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists the static pages and every vehicle page', async () => {
    const updatedAt = new Date('2026-11-01T00:00:00Z')
    findMany.mockResolvedValue([{ id: 'v_1', updatedAt }])
    const urls = await sitemap()
    expect(urls.map((u) => u.url)).toEqual(expect.arrayContaining([
      'https://example.com', 'https://example.com/originals', 'https://example.com/vehicles/v_1',
    ]))
    expect(urls.find((u) => u.url.endsWith('/v_1'))?.lastModified).toBe(updatedAt)
  })

  it('returns the static pages when the database fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    findMany.mockRejectedValue(new Error('down'))
    const urls = await sitemap()
    expect(urls.length).toBeGreaterThan(0)
    expect(urls.every((u) => !u.url.includes('/vehicles/'))).toBe(true)
  })
})

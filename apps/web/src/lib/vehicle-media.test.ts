import { describe, it, expect, vi, beforeEach } from 'vitest'

const getRaw = vi.fn()
vi.mock('./api-client', () => ({ apiClient: { getRaw } }))

const { getUploadedGalleryImages } = await import('./vehicle-media')
const ok = (urls: string[]) => new Response(JSON.stringify({ data: urls.map((url) => ({ url, expiresAt: 'x' })) }))

describe('getUploadedGalleryImages', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns exterior photos then interior photos, labelled in order', async () => {
    getRaw.mockImplementation((path: string) => Promise.resolve(
      path.includes('EXTERIOR_IMAGE') ? ok(['https://s/e1', 'https://s/e2']) : ok(['https://s/i1']),
    ))
    expect(await getUploadedGalleryImages('veh_1')).toEqual([
      { url: 'https://s/e1', label: 'Photo 1' },
      { url: 'https://s/e2', label: 'Photo 2' },
      { url: 'https://s/i1', label: 'Interior 1' },
    ])
    expect(getRaw).toHaveBeenCalledWith('/vehicles/veh_1/media?type=EXTERIOR_IMAGE')
  })

  it('returns an empty list when the API fails, so the page still renders', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    getRaw.mockResolvedValue(new Response('{}', { status: 500 }))
    expect(await getUploadedGalleryImages('veh_1')).toEqual([])
  })
})
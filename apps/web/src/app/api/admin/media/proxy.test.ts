import { describe, it, expect, vi, beforeEach } from 'vitest'

const requireAdmin = vi.fn()
vi.mock('@/lib/admin', () => ({ requireAdmin }))

const { adminProxy, readJsonObject } = await import('./proxy')

describe('adminProxy', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns 403 and never calls the API for a non-admin', async () => {
    requireAdmin.mockRejectedValue(new Error('Forbidden'))
    const call = vi.fn()
    expect((await adminProxy(call)).status).toBe(403)
    expect(call).not.toHaveBeenCalled()
  })

  it('returns the API data, or 204 when there is none', async () => {
    requireAdmin.mockResolvedValue({ user: { id: 'a' } })
    expect(await (await adminProxy(() => Promise.resolve({ id: 'm_1' }))).json()).toEqual({ data: { id: 'm_1' } })
    expect((await adminProxy(() => Promise.resolve(undefined))).status).toBe(204)
  })

  it('returns 400 with the API message when the API rejects the request', async () => {
    requireAdmin.mockResolvedValue({ user: { id: 'a' } })
    const res = await adminProxy(() => Promise.reject(new Error('ENGINE_3D files must be at most 50 MB')))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'ENGINE_3D files must be at most 50 MB' })
  })
})

describe('readJsonObject', () => {
  it('returns only JSON objects', async () => {
    const req = (body: string) => new Request('http://x', { method: 'POST', body })
    expect(await readJsonObject(req('{"a":1}'))).toEqual({ a: 1 })
    expect(await readJsonObject(req('[1]'))).toBeNull()
    expect(await readJsonObject(req('nope'))).toBeNull()
  })
})
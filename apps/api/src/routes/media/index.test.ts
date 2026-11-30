import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import Fastify, { type FastifyInstance } from 'fastify'
import jwt from '@fastify/jwt'
import type { PrismaClient } from '@prisma/client'
import type { Redis } from 'ioredis'

vi.mock('../../lib/s3.js', () => ({
  UPLOAD_URL_TTL: 600,
  isStorageConfigured: vi.fn(() => true),
  createUploadUrl: vi.fn(() => Promise.resolve('https://storage.example.com/signed-put')),
  statObject: vi.fn(),
  deleteObject: vi.fn(() => Promise.resolve()),
}))

const s3 = await import('../../lib/s3.js')
const { mediaRoutes } = await import('./index.js')
const { newStorageKey } = await import('../../services/media-upload.js')

const MB = 1024 * 1024
const IMAGE = { vehicleId: 'veh_1', type: 'EXTERIOR_IMAGE', contentType: 'image/jpeg', size: MB }

function buildApp(isAdmin = true) {
  const prisma = {
    user: { findUnique: vi.fn().mockResolvedValue({ isAdmin }) },
    subscription: { findUnique: vi.fn().mockResolvedValue(null) },
    vehicle: { findUnique: vi.fn().mockResolvedValue({ id: 'veh_1' }) },
    media: {
      findFirst: vi.fn().mockResolvedValue({ sortOrder: 2 }),
      findUnique: vi.fn().mockResolvedValue({ storageKey: 'vehicles/veh_1/exterior_image/k.jpg' }),
      create: vi.fn((args: { data: object }) => Promise.resolve({ id: 'm_1', ...args.data })),
      delete: vi.fn().mockResolvedValue({}),
    },
  }
  const app = Fastify({ logger: false })
  void app.register(jwt, { secret: 'test-jwt-secret-32-chars-minimum' })
  app.decorate('prisma', prisma as unknown as PrismaClient)
  app.decorate('redis', null as unknown as Redis)
  void app.register(mediaRoutes, { prefix: '/media' })
  return { app, prisma }
}

const auth = (app: FastifyInstance) => ({ authorization: `Bearer ${app.jwt.sign({ userId: 'admin_1', tier: 'FREE' })}` })

describe('media routes', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => vi.mocked(s3.isStorageConfigured).mockReturnValue(true))

  it('should return 401 without a token and 403 for a non-admin', async () => {
    const { app } = buildApp(false)
    await app.ready()
    expect((await app.inject({ method: 'POST', url: '/media/uploads', payload: IMAGE })).statusCode).toBe(401)
    expect((await app.inject({ method: 'POST', url: '/media/uploads', payload: IMAGE, headers: auth(app) })).statusCode).toBe(403)
    expect(s3.createUploadUrl).not.toHaveBeenCalled()
  })

  it('should return a presigned PUT signed with the declared type and size', async () => {
    const { app } = buildApp()
    await app.ready()
    const res = await app.inject({ method: 'POST', url: '/media/uploads', headers: auth(app), payload: IMAGE })
    expect(res.statusCode).toBe(200)
    const { data } = res.json<{ data: { uploadUrl: string; storageKey: string } }>()
    expect(data.uploadUrl).toBe('https://storage.example.com/signed-put')
    expect(s3.createUploadUrl).toHaveBeenCalledWith(data.storageKey, 'image/jpeg', MB)
  })

  it('should return 400 for a disallowed file and 503 when storage is not configured', async () => {
    const { app } = buildApp()
    await app.ready()
    const bad = await app.inject({ method: 'POST', url: '/media/uploads', headers: auth(app), payload: { ...IMAGE, contentType: 'text/html' } })
    expect(bad.statusCode).toBe(400)
    vi.mocked(s3.isStorageConfigured).mockReturnValue(false)
    const off = await app.inject({ method: 'POST', url: '/media/uploads', headers: auth(app), payload: IMAGE })
    expect(off.statusCode).toBe(503)
  })

  it('should record an upload after checking the stored object, at the end of the order', async () => {
    const { app, prisma } = buildApp()
    await app.ready()
    const storageKey = newStorageKey('veh_1', 'EXTERIOR_IMAGE', 'jpg')
    vi.mocked(s3.statObject).mockResolvedValue({ size: MB, contentType: 'image/jpeg' })
    const res = await app.inject({
      method: 'POST', url: '/media', headers: auth(app),
      payload: { vehicleId: 'veh_1', type: 'EXTERIOR_IMAGE', storageKey, isPro: false },
    })
    expect(res.statusCode).toBe(201)
    expect(prisma.media.create).toHaveBeenCalledWith({
      data: { vehicleId: 'veh_1', type: 'EXTERIOR_IMAGE', storageKey, isPro: false, sortOrder: 3 },
    })
  })

  it('should refuse a key from another vehicle and delete an object that breaks the rules', async () => {
    const { app, prisma } = buildApp()
    await app.ready()
    const other = await app.inject({
      method: 'POST', url: '/media', headers: auth(app),
      payload: { vehicleId: 'veh_1', type: 'EXTERIOR_IMAGE', storageKey: newStorageKey('veh_2', 'EXTERIOR_IMAGE', 'jpg') },
    })
    expect(other.statusCode).toBe(400)

    const storageKey = newStorageKey('veh_1', 'EXTERIOR_IMAGE', 'jpg')
    vi.mocked(s3.statObject).mockResolvedValue({ size: 20 * MB, contentType: 'image/jpeg' })
    const big = await app.inject({
      method: 'POST', url: '/media', headers: auth(app), payload: { vehicleId: 'veh_1', type: 'EXTERIOR_IMAGE', storageKey },
    })
    expect(big.statusCode).toBe(400)
    expect(s3.deleteObject).toHaveBeenCalledWith(storageKey)
    expect(prisma.media.create).not.toHaveBeenCalled()
  })

  it('should delete the row and then the stored object', async () => {
    const { app, prisma } = buildApp()
    await app.ready()
    const res = await app.inject({ method: 'DELETE', url: '/media/m_1', headers: auth(app) })
    expect(res.statusCode).toBe(204)
    expect(prisma.media.delete).toHaveBeenCalledWith({ where: { id: 'm_1' } })
    expect(s3.deleteObject).toHaveBeenCalledWith('vehicles/veh_1/exterior_image/k.jpg')
  })
})
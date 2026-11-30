import { describe, it, expect, vi, beforeEach } from 'vitest'
import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import type { PrismaClient } from '@prisma/client'
import type { Redis } from 'ioredis'
import { defaultStudioBuild } from '@decar/shared'

const { buildRoutes } = await import('./index.js')

const ROW = { id: 'b_1', userId: 'u_1', name: 'M4', configJson: {}, thumbnail: null, isPublic: false, createdAt: new Date(), updatedAt: new Date() }

function buildApp(tier: 'FREE' | 'PRO' = 'PRO') {
  const prisma = {
    subscription: { findUnique: vi.fn().mockResolvedValue({ tier }) },
    vehicleBuild: {
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn((args: { data: object }) => Promise.resolve({ ...ROW, ...args.data })),
      findUnique: vi.fn().mockResolvedValue(ROW),
      update: vi.fn((args: { data: object }) => Promise.resolve({ ...ROW, ...args.data })),
    },
  }
  const app = Fastify({ logger: false })
  void app.register(jwt, { secret: 'test-jwt-secret-32-chars-minimum' })
  app.decorate('prisma', prisma as unknown as PrismaClient)
  app.decorate('redis', null as unknown as Redis)
  void app.register(buildRoutes, { prefix: '/builds' })
  return { app, prisma }
}

const studio = defaultStudioBuild('bmw-m4-g82', '#f1f1ef')

describe('POST /builds', () => {
  beforeEach(() => vi.clearAllMocks())

  it('should store a valid Builder 2.0 build as sent', async () => {
    const { app, prisma } = buildApp()
    await app.ready()
    const res = await app.inject({
      method: 'POST', url: '/builds', payload: { name: 'My M4', config: studio },
      headers: { authorization: `Bearer ${app.jwt.sign({ userId: 'u_1', tier: 'PRO' })}` },
    })
    expect(res.statusCode).toBe(201)
    expect(prisma.vehicleBuild.create).toHaveBeenCalledWith({
      data: { userId: 'u_1', name: 'My M4', configJson: studio, thumbnail: null },
    })
  })

  it('should return 400 and store nothing for an invalid config', async () => {
    const { app, prisma } = buildApp()
    await app.ready()
    const res = await app.inject({
      method: 'POST', url: '/builds', payload: { name: 'x', config: { ...studio, rideHeightMm: 999 } },
      headers: { authorization: `Bearer ${app.jwt.sign({ userId: 'u_1', tier: 'PRO' })}` },
    })
    expect(res.statusCode).toBe(400)
    expect(prisma.vehicleBuild.create).not.toHaveBeenCalled()
  })
})

describe('PATCH /builds/:id', () => {
  beforeEach(() => vi.clearAllMocks())

  it('should return 400 for an invalid update and 404 for another user build', async () => {
    const { app, prisma } = buildApp()
    await app.ready()
    const auth = { authorization: `Bearer ${app.jwt.sign({ userId: 'u_1', tier: 'PRO' })}` }
    const bad = await app.inject({ method: 'PATCH', url: '/builds/b_1', payload: { isPublic: 'yes' }, headers: auth })
    expect(bad.statusCode).toBe(400)
    prisma.vehicleBuild.findUnique.mockResolvedValue({ ...ROW, userId: 'someone_else' })
    const other = await app.inject({ method: 'PATCH', url: '/builds/b_1', payload: { isPublic: true }, headers: auth })
    expect(other.statusCode).toBe(404)
    expect(prisma.vehicleBuild.update).not.toHaveBeenCalled()
  })
})
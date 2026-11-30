import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify'
import jwt from '@fastify/jwt'
import type { PrismaClient } from '@prisma/client'

import { authRoutes } from '../routes/auth/token.js'
import { isInternalSecret, rateLimitKey, rateLimitPlugin } from './rate-limit.js'

const SECRET = 'test-internal-secret'
const originalEnv = { ...process.env }

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false })
  app.decorate('redis', null)
  app.decorate('prisma', { subscription: { findUnique: vi.fn().mockResolvedValue(null) } } as unknown as PrismaClient)
  await app.register(jwt, { secret: 'test-jwt-secret-32-chars-minimum' })
  await app.register(rateLimitPlugin)
  await app.register(authRoutes, { prefix: '/auth' })
  app.get('/ping', () => ({ ok: true }))
  await app.ready()
  return app
}

const token = (app: FastifyInstance, payload: object) =>
  app.inject({ method: 'POST', url: '/auth/token', payload })

const request = (headers: Record<string, string>, ip = '10.0.0.1') =>
  ({ headers, ip, body: undefined }) as unknown as FastifyRequest

describe('isInternalSecret', () => {
  beforeEach(() => { process.env['API_INTERNAL_SECRET'] = SECRET })
  afterEach(() => { process.env = { ...originalEnv } })

  it('returns true only for the exact secret', () => {
    expect(isInternalSecret(SECRET)).toBe(true)
    expect(isInternalSecret(`${SECRET}x`)).toBe(false)
    expect(isInternalSecret('test-internal-secreT')).toBe(false)
    expect(isInternalSecret(undefined)).toBe(false)
  })

  it('returns false when the secret is not configured', () => {
    delete process.env['API_INTERNAL_SECRET']
    expect(isInternalSecret('')).toBe(false)
  })
})

describe('rateLimitKey', () => {
  let app: FastifyInstance
  beforeEach(async () => { app = await buildApp() })
  afterEach(async () => { process.env = { ...originalEnv }; await app.close() })

  it('returns the user from a valid bearer token', () => {
    const jwtToken = app.jwt.sign({ userId: 'u_1', tier: 'FREE' })
    expect(rateLimitKey(app, request({ authorization: `Bearer ${jwtToken}` }))).toBe('user:u_1')
  })

  it('returns the IP for a forged bearer token', () => {
    expect(rateLimitKey(app, request({ authorization: 'Bearer not-a-jwt' }))).toBe('ip:10.0.0.1')
  })

  it('returns the x-real-ip address only on Vercel, where the platform sets it', () => {
    expect(rateLimitKey(app, request({ 'x-real-ip': '203.0.113.9' }))).toBe('ip:10.0.0.1')
    process.env['VERCEL'] = '1'
    expect(rateLimitKey(app, request({ 'x-real-ip': '203.0.113.9' }))).toBe('ip:203.0.113.9')
  })
})

describe('POST /auth/token rate limit', () => {
  let app: FastifyInstance
  beforeEach(async () => {
    process.env['API_INTERNAL_SECRET'] = SECRET
    app = await buildApp()
  })
  afterEach(async () => { process.env = { ...originalEnv }; await app.close() })

  it('should count token requests per user, so many users behind one server IP are not blocked', async () => {
    for (let i = 0; i < 15; i++) {
      expect((await token(app, { secret: SECRET, userId: `u_${i}` })).statusCode).toBe(200)
      expect((await token(app, { secret: SECRET, userId: 'u_busy' })).statusCode).toBe(200)
    }
  })

  it('should return 429 after 10 wrong-secret attempts from one IP', async () => {
    for (let i = 0; i < 10; i++) expect((await token(app, { secret: 'guess', userId: 'u_1' })).statusCode).toBe(401)
    expect((await token(app, { secret: 'guess', userId: 'u_1' })).statusCode).toBe(429)
  })

  it('should still issue tokens for a user after their IP is blocked for guessing', async () => {
    for (let i = 0; i < 11; i++) await token(app, { secret: 'guess', userId: 'u_1' })
    expect((await token(app, { secret: SECRET, userId: 'u_1' })).statusCode).toBe(200)
  })
})

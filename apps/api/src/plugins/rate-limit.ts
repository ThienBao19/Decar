import { timingSafeEqual } from 'crypto'
import fp from 'fastify-plugin'
import rateLimit from '@fastify/rate-limit'
import type { FastifyInstance, FastifyRequest } from 'fastify'

// Almost every call reaches the API from the web app's servers, not from browsers, so an IP
// key would put every user in one bucket. Count per user when the request says who it is
// for, and per client IP otherwise (direct callers, bots, guessing the internal secret).

export const GLOBAL_MAX_PER_MINUTE = 100
const NAMESPACE = 'decar-rl:'

// Constant-time, so response timing doesn't reveal how much of a guess matched
export function isInternalSecret(value: unknown): boolean {
  const expected = process.env['API_INTERNAL_SECRET']
  if (!expected || typeof value !== 'string') return false
  const a = Buffer.from(value)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

// Vercel sets x-real-ip to the caller's address and overwrites any value the client sent
function clientIp(req: FastifyRequest): string {
  const real = process.env['VERCEL'] ? req.headers['x-real-ip'] : undefined
  return typeof real === 'string' && real ? real : req.ip
}

export function rateLimitKey(app: FastifyInstance, req: FastifyRequest): string {
  // The web server minting a token for one of its users
  const body = req.body as { secret?: unknown; userId?: unknown } | undefined
  if (body && typeof body.userId === 'string' && isInternalSecret(body.secret)) return `user:${body.userId}`

  const auth = req.headers.authorization
  if (auth?.startsWith('Bearer ')) {
    try {
      const { userId } = app.jwt.verify<{ userId: string }>(auth.slice(7))
      return `user:${userId}`
    } catch {
      // Invalid or expired token: fall through to the IP
    }
  }
  return `ip:${clientIp(req)}`
}

export const rateLimitPlugin = fp(async (app: FastifyInstance) => {
  await app.register(rateLimit, {
    max: GLOBAL_MAX_PER_MINUTE,
    timeWindow: '1 minute',
    // After body parsing, so the token route can be keyed by the user it is for
    hook: 'preHandler',
    keyGenerator: (req) => rateLimitKey(app, req),
    // Shared across serverless instances when Redis is up; in memory per instance otherwise
    ...(app.redis && { redis: app.redis, nameSpace: NAMESPACE }),
    // A Redis outage must not take the API down with it
    skipOnError: true,
  })
})
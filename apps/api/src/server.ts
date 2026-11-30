import 'dotenv/config'

// Runtime only: startup failures are handled in start() and exit the process
process.on('unhandledRejection', (reason) => {
  console.error('[server] unhandledRejection:', reason)
})

import Fastify from 'fastify'
import helmet from '@fastify/helmet'
import cors from '@fastify/cors'
import sensible from '@fastify/sensible'

import { prismaPlugin } from './plugins/prisma.js'
import { redisPlugin } from './plugins/redis.js'
import { jwtPlugin } from './plugins/auth.js'
import { rateLimitPlugin } from './plugins/rate-limit.js'
import { vehicleRoutes } from './routes/vehicles/index.js'
import { authRoutes } from './routes/auth/token.js'
import { userRoutes } from './routes/users/me.js'
import { subscriptionRoutes } from './routes/subscriptions/index.js'
import { comparisonRoutes } from './routes/comparisons/index.js'
import { buildRoutes } from './routes/builds/index.js'
import { mediaRoutes } from './routes/media/index.js'
import { checkStorage } from './lib/s3.js'

const app = Fastify({
  logger:
    process.env.NODE_ENV === 'development'
      ? { transport: { target: 'pino-pretty' } }
      : { redact: ['req.headers.authorization'] },
})

// If a step hangs without throwing (e.g. an unreachable database), fail with its name
// instead of leaving the platform to time the request out
const STARTUP_TIMEOUT_MS = 20_000
let stage = 'starting'

async function registerPlugins() {
  stage = 'security plugins'
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
      },
    },
  })
  // CORS — only allow the web app origin
  await app.register(cors, {
    origin: process.env.ALLOWED_ORIGIN?.split(',') ?? ['http://localhost:3000'],
    credentials: true,
  })
  await app.register(sensible)

  stage = 'database (prisma)'
  await app.register(prismaPlugin)
  stage = 'redis'
  await app.register(redisPlugin)
  stage = 'jwt'
  await app.register(jwtPlugin)
  // Needs Redis (shared counters) and JWT (per-user keys); routes override the limit
  stage = 'rate limit'
  await app.register(rateLimitPlugin)
}

async function registerRoutes() {
  stage = 'routes'
  await app.register(vehicleRoutes, { prefix: '/vehicles' })
  await app.register(authRoutes, { prefix: '/auth' })
  await app.register(userRoutes, { prefix: '/users' })
  await app.register(subscriptionRoutes, { prefix: '/subscriptions' })
  await app.register(comparisonRoutes, { prefix: '/comparisons' })
  await app.register(buildRoutes, { prefix: '/builds' })
  await app.register(mediaRoutes, { prefix: '/media' })
  app.get('/health', () => ({ status: 'ok' }))
  // Says only whether the media bucket answers, never why not (that is in the logs)
  app.get('/health/storage', {
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    handler: async (_req, reply) => {
      const isUp = await checkStorage()
      if (!isUp) app.log.warn('media storage unreachable or not configured')
      return reply.status(isUp ? 200 : 503).send({ status: isUp ? 'ok' : 'error' })
    },
  })
}

function failStartup(err: unknown): never {
  console.error(`[server] startup failed during: ${stage}`, err)
  process.exit(1)
}

async function start() {
  const timer = setTimeout(() => {
    console.error(`[server] startup timed out after ${STARTUP_TIMEOUT_MS / 1000}s during: ${stage}`)
    process.exit(1)
  }, STARTUP_TIMEOUT_MS)
  try {
    await registerPlugins()
    await registerRoutes()
    // Boot plugins now so listen() reaches the server in the same tick and the host captures it
    stage = 'ready'
    await app.ready()
  } catch (err) {
    failStartup(err)
  } finally {
    clearTimeout(timer)
  }
  stage = 'listen'
  const port = Number(process.env.PORT ?? 3001)
  // Not awaited: Vercel captures the server by replacing listen() without binding a port, so
  // the promise never resolves there, and awaiting it would keep this module from finishing
  app
    .listen({ port, host: '0.0.0.0' })
    .then(() => app.log.info(`API listening on port ${port}`))
    .catch(failStartup)
}

await start()
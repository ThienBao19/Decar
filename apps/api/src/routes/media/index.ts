import type { FastifyInstance } from 'fastify'
import { z } from 'zod'

import { requireAuth } from '../../middleware/requireAuth.js'
import { requireAdmin } from '../../middleware/requireAdmin.js'
import { createUploadUrl, deleteObject, isStorageConfigured, statObject, UPLOAD_URL_TTL } from '../../lib/s3.js'
import { checkUpload, isKeyFor, MEDIA_TYPES, newStorageKey } from '../../services/media-upload.js'

// Admin media uploads: 1) POST /media/uploads returns a presigned PUT, 2) the browser
// uploads the file straight to storage, 3) POST /media records it after checking the object.

const mediaType = z.enum(MEDIA_TYPES as [typeof MEDIA_TYPES[number], ...typeof MEDIA_TYPES])

const uploadBody = z.object({
  vehicleId: z.string().min(1).max(64),
  type: mediaType,
  contentType: z.string().min(1).max(100),
  size: z.number().int(),
})

const confirmBody = z.object({
  vehicleId: z.string().min(1).max(64),
  type: mediaType,
  storageKey: z.string().min(1).max(300),
  isPro: z.boolean().default(false),
})

const ADMIN = { preHandler: [requireAuth, requireAdmin] }

export function mediaRoutes(app: FastifyInstance): Promise<void> {
  app.post('/uploads', {
    ...ADMIN,
    handler: async (req, reply) => {
      if (!isStorageConfigured()) return reply.status(503).send({ error: 'Media storage is not configured', statusCode: 503 })
      const body = uploadBody.safeParse(req.body)
      if (!body.success) return reply.status(400).send({ error: 'Invalid request body', statusCode: 400 })
      const { vehicleId, type, contentType, size } = body.data
      const check = checkUpload(type, contentType, size)
      if (!check.ok) return reply.status(400).send({ error: check.error, statusCode: 400 })
      const vehicle = await app.prisma.vehicle.findUnique({ where: { id: vehicleId }, select: { id: true } })
      if (!vehicle) return reply.status(404).send({ error: 'Vehicle not found', statusCode: 404 })

      const storageKey = newStorageKey(vehicleId, type, check.ext)
      const uploadUrl = await createUploadUrl(storageKey, contentType, size)
      return reply.status(200).send({ data: { uploadUrl, storageKey, expiresIn: UPLOAD_URL_TTL } })
    },
  })

  app.post('/', {
    ...ADMIN,
    handler: async (req, reply) => {
      const body = confirmBody.safeParse(req.body)
      if (!body.success) return reply.status(400).send({ error: 'Invalid request body', statusCode: 400 })
      const { vehicleId, type, storageKey, isPro } = body.data
      if (!isKeyFor(storageKey, vehicleId, type)) return reply.status(400).send({ error: 'Storage key does not match', statusCode: 400 })

      // The browser only claims it uploaded; check what is actually stored
      const stored = await statObject(storageKey)
      if (!stored) return reply.status(400).send({ error: 'Upload not found in storage', statusCode: 400 })
      const check = checkUpload(type, stored.contentType ?? '', stored.size)
      if (!check.ok) {
        await deleteObject(storageKey)
        return reply.status(400).send({ error: check.error, statusCode: 400 })
      }

      const last = await app.prisma.media.findFirst({
        where: { vehicleId, type }, orderBy: { sortOrder: 'desc' }, select: { sortOrder: true },
      })
      const media = await app.prisma.media.create({
        data: { vehicleId, type, storageKey, isPro, sortOrder: (last?.sortOrder ?? -1) + 1 },
      })
      return reply.status(201).send({ data: media })
    },
  })

  app.delete('/:id', {
    ...ADMIN,
    handler: async (req, reply) => {
      const { id } = req.params as { id: string }
      const media = await app.prisma.media.findUnique({ where: { id }, select: { storageKey: true } })
      if (!media) return reply.status(404).send({ error: 'Media not found', statusCode: 404 })
      // Row first: a leftover object costs a little storage, a row without its file breaks a page
      await app.prisma.media.delete({ where: { id } })
      await deleteObject(media.storageKey).catch((err: unknown) => app.log.warn({ err, id }, 'media object not deleted'))
      return reply.status(204).send()
    },
  })
  return Promise.resolve()
}

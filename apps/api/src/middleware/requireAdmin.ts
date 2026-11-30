import type { FastifyRequest, FastifyReply } from 'fastify'

// Runs after requireAuth. The JWT carries no admin flag, so read it fresh: revoking
// admin in the database takes effect on the next request
export async function requireAdmin(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const user = await req.server.prisma.user.findUnique({ where: { id: req.user.userId }, select: { isAdmin: true } })
  if (!user?.isAdmin) return reply.status(403).send({ error: 'Admin only', statusCode: 403 })
}

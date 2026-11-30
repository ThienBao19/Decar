import { apiClient } from '@/lib/api-client'

import { adminProxy } from '../proxy'

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  return adminProxy(async (session) => {
    await apiClient.del(`/media/${encodeURIComponent(params.id)}`, { session })
    return undefined
  })
}
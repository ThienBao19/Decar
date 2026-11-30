import { NextResponse } from 'next/server'

import { requireAdmin } from '@/lib/admin'

// Admin media calls go through the web server, which holds the API credentials. The API
// checks admin rights again; this check just answers early with a clean status
export async function adminProxy(call: (session: Awaited<ReturnType<typeof requireAdmin>>) => Promise<unknown>) {
  let session
  try {
    session = await requireAdmin()
  } catch {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  try {
    const data = await call(session)
    return data === undefined ? new NextResponse(null, { status: 204 }) : NextResponse.json({ data })
  } catch (err) {
    // The API's messages are written for users ("ENGINE_3D files must be at most 50 MB")
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Request failed' }, { status: 400 })
  }
}

export async function readJsonObject(req: Request): Promise<Record<string, unknown> | null> {
  const body: unknown = await req.json().catch(() => null)
  return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null
}
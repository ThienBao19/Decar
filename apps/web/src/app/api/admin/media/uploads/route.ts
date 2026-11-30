import { NextResponse } from 'next/server'

import { apiClient } from '@/lib/api-client'

import { adminProxy, readJsonObject } from '../proxy'

// Step 1 of an upload: a presigned PUT the browser sends the file to
export async function POST(req: Request) {
  const body = await readJsonObject(req)
  if (!body) return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  return adminProxy((session) => apiClient.post('/media/uploads', body, { session }))
}
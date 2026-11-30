import { NextResponse } from 'next/server'

import { apiClient } from '@/lib/api-client'

import { adminProxy, readJsonObject } from './proxy'

// Step 3 of an upload: record the stored file against the vehicle
export async function POST(req: Request) {
  const body = await readJsonObject(req)
  if (!body) return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  return adminProxy((session) => apiClient.post('/media', body, { session }))
}
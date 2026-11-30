'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

const TYPES = [
  { value: 'EXTERIOR_IMAGE', label: 'Exterior photo', accept: 'image/jpeg,image/png,image/webp' },
  { value: 'INTERIOR_IMAGE', label: 'Interior photo', accept: 'image/jpeg,image/png,image/webp' },
  { value: 'ENGINE_IMAGE', label: 'Engine photo', accept: 'image/jpeg,image/png,image/webp' },
  { value: 'EXTERIOR_3D', label: 'Exterior 3D (.glb)', accept: '.glb' },
  { value: 'INTERIOR_3D', label: 'Interior 3D (.glb)', accept: '.glb' },
  { value: 'ENGINE_3D', label: 'Engine 3D (.glb)', accept: '.glb' },
] as const

// Browsers often report .glb files with an empty or generic type
const contentTypeOf = (file: File) => (file.name.toLowerCase().endsWith('.glb') ? 'model/gltf-binary' : file.type)

async function postJson<T>(url: string, body: object): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const json = (await res.json().catch(() => ({}))) as { data?: T; error?: string }
  if (!res.ok || json.data === undefined) throw new Error(json.error ?? `Request failed (${res.status})`)
  return json.data
}

export function MediaUploader({ vehicleId }: { vehicleId: string }) {
  const router = useRouter()
  const [type, setType] = useState<(typeof TYPES)[number]['value']>('EXTERIOR_IMAGE')
  const [isPro, setIsPro] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)

  const handleUpload = async (file: File) => {
    setIsBusy(true)
    try {
      const contentType = contentTypeOf(file)
      setStatus(`Preparing ${file.name}…`)
      const { uploadUrl, storageKey } = await postJson<{ uploadUrl: string; storageKey: string }>(
        '/api/admin/media/uploads', { vehicleId, type, contentType, size: file.size },
      )
      setStatus(`Uploading ${file.name}…`)
      // Straight to storage: the file never passes through our servers
      const put = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': contentType }, body: file })
      if (!put.ok) throw new Error(`Storage rejected the upload (${put.status})`)
      await postJson('/api/admin/media', { vehicleId, type, storageKey, isPro })
      setStatus(`Uploaded ${file.name}`)
      router.refresh()
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setIsBusy(false)
    }
  }

  const accept = TYPES.find((t) => t.value === type)?.accept
  return (
    <div className="space-y-3 rounded-xl border border-gray-800 bg-gray-950 p-4">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <select value={type} onChange={(e) => setType(e.target.value as typeof type)} disabled={isBusy}
          className="rounded-md border border-gray-700 bg-gray-900 px-2 py-1">
          {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <label className="flex items-center gap-2 text-gray-300">
          <input type="checkbox" checked={isPro} onChange={(e) => setIsPro(e.target.checked)} disabled={isBusy} />
          Pro only
        </label>
        <input type="file" accept={accept} disabled={isBusy} className="text-gray-300"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void handleUpload(f) }} />
      </div>
      <p className="text-xs text-gray-500">Photos: JPEG, PNG or WebP up to 10 MB. 3D: .glb up to 50 MB.</p>
      {status && <p className="text-sm text-gray-300" role="status">{status}</p>}
    </div>
  )
}

export function DeleteMediaButton({ mediaId }: { mediaId: string }) {
  const router = useRouter()
  const [isBusy, setIsBusy] = useState(false)
  const handleDelete = async () => {
    if (!window.confirm('Delete this file? It is removed from storage and cannot be restored.')) return
    setIsBusy(true)
    const res = await fetch(`/api/admin/media/${encodeURIComponent(mediaId)}`, { method: 'DELETE' })
    setIsBusy(false)
    if (res.ok) router.refresh()
    else window.alert('Delete failed')
  }
  return (
    <button type="button" onClick={() => void handleDelete()} disabled={isBusy}
      className="rounded-md border border-red-900 px-2 py-1 text-xs text-red-300 hover:bg-red-950">
      Delete
    </button>
  )
}
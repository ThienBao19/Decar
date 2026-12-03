'use client'

import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { BUILD_NAME_MAX } from '@decar/shared'

import { getModel } from '@/lib/model-registry'
import { builderApi } from '@/lib/builder-api'
import { OriginalBadge } from '@/components/builder/OriginalBadge'
import { StudioBuildPanel } from '@/components/builder/StudioBuildPanel'
import { DEFAULT_PAINT, useStudioBuildStore } from '@/store/studio-build-store'

const StudioViewer = dynamic(() => import('@/components/viewer/StudioViewer').then((m) => m.StudioViewer), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-[12px] text-[#5a5a5a]">Loading studio…</div>,
})

const BTN = 'rounded-md border px-3 py-1.5 text-[12px] transition'

export default function StudioBuilderPage() {
  const router = useRouter()
  const [shareUrl, setShareUrl] = useState<string | null>(null)
  const [isCopied, setIsCopied] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const { config, savedId, isDirty, isSaving, saveError, update, reset, save, load } = useStudioBuildStore(useShallow((s) => s))
  const model = getModel(config.modelId)
  const studio = model?.studio ?? null
  const stockPaint = studio?.paint?.presets[0]?.hex ?? DEFAULT_PAINT

  // ?id from window, not useSearchParams, to avoid a Suspense bailout on this client page
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const id = params.get('id')
    if (!id) {
      // ?model=<id> from the Originals page: start a build on that body in its stock paint
      const bodyId = params.get('model')
      const body = bodyId ? getModel(bodyId) : null
      if (body?.studio) {
        useStudioBuildStore.getState().changeBody(body.id, body.studio.paint?.presets[0]?.hex ?? DEFAULT_PAINT)
      }
      return
    }
    load(id)
      .then(() => {
        const ownId = useStudioBuildStore.getState().savedId
        if (ownId) setShareUrl(`${window.location.origin}/builder?id=${ownId}`)
      })
      .catch((err: unknown) => {
        setLoadError(err instanceof Error && err.message === 'CLASSIC_BUILD'
          ? 'This build was made in the retired classic builder and can no longer be opened.'
          : 'Could not load this build. It may be private or deleted.')
      })
  }, [load, router])

  const handleSave = useCallback(async () => {
    try {
      const id = await save()
      setShareUrl(`${window.location.origin}/builder?id=${id}`)
    } catch {
      // The store keeps the message in saveError
    }
  }, [save])

  const handleShare = useCallback(async () => {
    if (!savedId || !shareUrl) return
    await builderApi.update(savedId, { isPublic: true })
    await navigator.clipboard.writeText(shareUrl)
    setIsCopied(true)
    setTimeout(() => setIsCopied(false), 2000)
  }, [savedId, shareUrl])

  if (!model || !studio) {
    return <main className="flex h-screen items-center justify-center bg-[#080808] text-[13px] text-[#8a8a8a]">This car is not available in the builder.</main>
  }

  return (
    <main className="flex h-screen flex-col bg-[#080808] text-[#fafafa]">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#1e1e1e] px-4 md:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden text-[13px] font-semibold tracking-widest md:inline">BUILDER</span>
          <span className="hidden text-[12px] text-[#5a5a5a] md:inline">{model.title}</span>
          {model.original && <span className="hidden md:inline"><OriginalBadge /></span>}
          <input value={config.name} onChange={(e) => update({ name: e.target.value })} maxLength={BUILD_NAME_MAX} aria-label="Build name"
            className="min-w-0 rounded border border-transparent bg-transparent px-2 py-0.5 text-[12px] text-[#bdbdbd] outline-none hover:border-[#2a2a2a] focus:border-[#444]" />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {(loadError ?? saveError) && <span className="hidden text-[11px] text-[#ff5a5a] md:inline">{loadError ?? (saveError === 'Unauthorized' ? 'Sign in to save builds' : saveError)}</span>}
          <button type="button" onClick={() => reset(config.modelId, stockPaint)} className={`${BTN} border-[#2a2a2a] text-[#8a8a8a] hover:text-[#e5e5e5]`}>Reset</button>
          {savedId && shareUrl && (
            <button type="button" onClick={() => void handleShare()} className={`${BTN} border-[#2a2a2a] text-[#8a8a8a] hover:text-[#e5e5e5]`}>
              {isCopied ? 'Copied!' : 'Share'}
            </button>
          )}
          <button type="button" onClick={() => void handleSave()} disabled={isSaving || (!isDirty && Boolean(savedId))}
            className={`${BTN} border-[#3a3a3a] bg-[#161616] text-[#e5e5e5] hover:border-[#555] disabled:cursor-not-allowed disabled:text-[#555]`}>
            {isSaving ? 'Saving…' : savedId ? 'Update' : 'Save'}
          </button>
          <button type="button" onClick={() => router.push('/drive')}
            className={`${BTN} border-[#ff4400]/40 bg-[#ff4400]/10 text-[#ff6a1a] hover:bg-[#ff4400]/20`}>
            Drive It →
          </button>
        </div>
      </header>

      <div className="flex flex-1 flex-col-reverse overflow-hidden md:flex-row">
        <aside className="h-[45%] shrink-0 border-t border-[#1e1e1e] bg-[#0c0c0c] md:h-auto md:w-80 md:border-r md:border-t-0">
          <StudioBuildPanel model={model} />
        </aside>
        <section className="relative min-h-0 flex-1">
          <StudioViewer model={model} title={config.name} build={config} />
        </section>
      </div>
    </main>
  )
}
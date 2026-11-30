'use client'

import { useEffect, useRef, useState } from 'react'
import type { ModelViewerElement } from '@google/model-viewer'

interface Props {
  arPath: string
  title: string
  className: string
}

type ArState = 'preparing' | 'ready' | 'unsupported' | 'failed'

// Phones and tablets only: AR needs ARCore (Android) or Quick Look (iPhone, iPad)
const isTouchDevice = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

// <model-viewer> launches the platform AR viewer: WebXR or Scene Viewer on Android, Quick Look
// on iOS (it converts the glTF to USDZ itself). It is prepared ahead, off screen, because iOS
// only opens Quick Look straight from a tap, with nothing awaited in between.
async function prepareViewer(arPath: string, title: string): Promise<ModelViewerElement> {
  await import('@google/model-viewer')
  const viewer = document.createElement('model-viewer')
  viewer.setAttribute('src', arPath)
  viewer.setAttribute('alt', title)
  viewer.setAttribute('ar', '')
  viewer.setAttribute('ar-modes', 'webxr scene-viewer quick-look')
  // Real size: the AR file is built in metres, so pinch-to-resize stays off
  viewer.setAttribute('ar-scale', 'fixed')
  viewer.setAttribute('ar-placement', 'floor')
  viewer.setAttribute('loading', 'eager')
  Object.assign(viewer.style, { position: 'fixed', width: '1px', height: '1px', left: '-10px', top: '0', opacity: '0', pointerEvents: 'none' })
  document.body.appendChild(viewer)
  await new Promise<void>((resolve, reject) => {
    viewer.addEventListener('load', () => resolve(), { once: true })
    viewer.addEventListener('error', () => reject(new Error('model failed to load')), { once: true })
  })
  return viewer
}

export function ArButton({ arPath, title, className }: Props) {
  const viewerRef = useRef<ModelViewerElement | null>(null)
  const [state, setState] = useState<ArState>('preparing')
  const [isTouch, setIsTouch] = useState(false)

  useEffect(() => {
    if (!isTouchDevice()) return
    setIsTouch(true)
    let isCancelled = false
    prepareViewer(arPath, title)
      .then((viewer) => {
        if (isCancelled) return viewer.remove()
        viewerRef.current = viewer
        setState(viewer.canActivateAR ? 'ready' : 'unsupported')
      })
      .catch(() => !isCancelled && setState('failed'))
    return () => {
      isCancelled = true
      viewerRef.current?.remove()
      viewerRef.current = null
    }
  }, [arPath, title])

  if (!isTouch) return null
  const label = { preparing: 'Preparing AR…', ready: 'View in AR', unsupported: 'AR not supported here', failed: 'AR unavailable' }[state]
  return (
    <button
      type="button"
      disabled={state !== 'ready'}
      onClick={() => void viewerRef.current?.activateAR()}
      className={className}
      title={state === 'unsupported' ? 'Needs Android with ARCore, or an iPhone or iPad' : undefined}
    >
      {label}
    </button>
  )
}
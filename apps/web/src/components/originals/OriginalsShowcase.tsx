'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useState } from 'react'

import { OriginalBadge } from '@/components/builder/OriginalBadge'
import { listOriginals } from '@/lib/originals'

const StudioViewer = dynamic(() => import('@/components/viewer/StudioViewer').then((m) => m.StudioViewer), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-[12px] text-[#4d4d4d]">Loading studio…</div>,
})

const ORIGINALS = listOriginals()

const metres = (mm: number) => `${(mm / 1000).toFixed(2)} m`

export function OriginalsShowcase() {
  const [selectedId, setSelectedId] = useState(ORIGINALS[0]?.model.id ?? '')
  const selected = ORIGINALS.find((o) => o.model.id === selectedId) ?? ORIGINALS[0]
  if (!selected) return null
  const { model, specs } = selected
  const specRows: [string, string][] = [
    ['Body', selected.bodyType],
    ['Length', metres(specs.lengthMm)],
    ['Width', metres(specs.widthMm)],
    ['Height', metres(specs.heightMm)],
    ['Wheelbase', metres(specs.wheelbaseMm)],
    ['Wheels', specs.wheels],
  ]

  return (
    <div>
      <div role="tablist" aria-label="Decar Originals" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {ORIGINALS.map((o) => {
          const isActive = o.model.id === selected.model.id
          return (
            <button key={o.model.id} type="button" role="tab" aria-selected={isActive} onClick={() => setSelectedId(o.model.id)}
              className={`rounded-xl border px-4 py-3 text-left transition ${isActive
                ? 'border-[#ff6a1a]/50 bg-[#ff6a1a]/[0.06]'
                : 'border-[#2e2e2e] bg-[#141414] hover:border-[#3e3e3e]'}`}>
              <span className="flex items-center justify-between gap-2">
                <span className="text-[15px] text-[#fafafa]">{o.model.title}</span>
                <span className="text-[11px] uppercase tracking-wider text-[#6b6b6b]">{o.bodyType}</span>
              </span>
              <span className="mt-1 block text-[12px] leading-snug text-[#898989]">{o.tagline}</span>
            </button>
          )
        })}
      </div>

      <div className="mt-6 overflow-hidden rounded-xl border border-[#2e2e2e]" style={{ height: 480 }}>
        {/* Keyed by car so the studio loads each model from scratch */}
        <StudioViewer key={model.id} model={model} title={model.title} />
      </div>

      <div className="mt-8 grid gap-8 md:grid-cols-[1fr_320px]">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-[22px] text-[#fafafa]">{model.title}</h2>
            <OriginalBadge />
          </div>
          <p className="mt-3 text-[14px] leading-relaxed text-[#b4b4b4]">{selected.description}</p>
          <ul className="mt-5 space-y-2">
            {selected.highlights.map((h) => (
              <li key={h} className="flex gap-2 text-[14px] text-[#b4b4b4]">
                <span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#ff8a4a]" />
                {h}
              </li>
            ))}
          </ul>
          <Link href={`/builder?model=${model.id}`}
            className="mt-6 inline-block rounded-md border border-[#ff4400]/40 bg-[#ff4400]/10 px-4 py-2 text-[13px] text-[#ff6a1a] transition hover:bg-[#ff4400]/20">
            Customize the {model.title} in the Builder →
          </Link>
        </div>
        <dl className="divide-y divide-[#242424] rounded-xl border border-[#242424] bg-[#141414]">
          {specRows.map(([label, value]) => (
            <div key={label} className="flex justify-between px-4 py-2.5 text-[13px]">
              <dt className="text-[#898989]">{label}</dt>
              <dd className="text-[#fafafa]">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}

import type { Metadata } from 'next'

import { OriginalsShowcase } from '@/components/originals/OriginalsShowcase'

export const metadata: Metadata = {
  title: 'Decar Originals',
  description: 'Cars Decar designs itself: seven body styles from a hatchback to a pickup, built from scratch and customizable in the Builder.',
}

export default function OriginalsPage() {
  return (
    <div className="mx-auto max-w-6xl px-6 py-16">
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#ff8a4a]">Decar Originals</p>
      <h1 className="mt-3 max-w-3xl text-[36px] font-normal leading-tight text-[#fafafa] md:text-[44px]">
        Cars we design ourselves.
      </h1>
      <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-[#898989]">
        Every Decar Original is built from scratch by our own design tools, not licensed from anyone. Turn them
        around in the studio, step inside, then make one yours in the Builder.
      </p>
      <div className="mt-10">
        <OriginalsShowcase />
      </div>
    </div>
  )
}

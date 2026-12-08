import Image from 'next/image'
import Link from 'next/link'

import { listOriginals } from '@/lib/originals'

// Homepage section: the first four Decar Originals with a snapshot each
const TEASER_COUNT = 4
export function OriginalsTeaser() {
  const originals = listOriginals().slice(0, TEASER_COUNT)
  if (!originals.length) return null
  return (
    <section className="mx-auto w-full max-w-7xl px-6 pb-20">
      <div className="mb-10 flex flex-col items-center gap-4 text-center">
        <p className="font-mono text-[12px] uppercase tracking-[1.2px] text-[#ff8a4a]">Decar Originals</p>
        <h2 className="max-w-xl text-[clamp(28px,4vw,36px)] font-normal leading-[1.25] text-[#fafafa]">
          Cars we design ourselves
        </h2>
        <p className="max-w-lg text-[15px] text-[#898989]">
          From a hatchback to a pickup, built from scratch by our own tools. Explore them in 3D, then make one yours.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {originals.map((o) => (
          <Link key={o.model.id} href="/originals"
            className="group overflow-hidden rounded-xl border border-[#2e2e2e] bg-[#141414] transition-colors hover:border-[#ff6a1a]/40">
            <Image src={`/originals/${o.model.id}.webp`} alt={`${o.model.title}, front three-quarter view`}
              width={960} height={600} sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
              className="aspect-[8/5] w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
            <div className="px-4 py-3">
              <div className="flex items-center justify-between">
                <span className="text-[15px] text-[#fafafa]">{o.model.title}</span>
                <span className="text-[11px] uppercase tracking-wider text-[#6b6b6b]">{o.bodyType}</span>
              </div>
              <p className="mt-1 text-[12px] text-[#898989]">{o.tagline}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  )
}

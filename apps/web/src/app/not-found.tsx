import Link from 'next/link'
import type { Metadata } from 'next'

import { Footer } from '@/components/layout/Footer'
import { Navbar } from '@/components/layout/Navbar'

export const metadata: Metadata = { title: 'Page not found' }

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-24 text-center">
        <p className="font-mono text-[12px] uppercase tracking-[1.2px] text-[#3ecf8e]">404</p>
        <h1 className="mt-3 text-[32px] font-normal text-[#fafafa]">This page took a wrong turn.</h1>
        <p className="mt-3 max-w-md text-[15px] text-[#898989]">
          The page you are looking for does not exist or has moved.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/vehicles"
            className="rounded-[9999px] bg-[#3ecf8e] px-6 py-[10px] text-[14px] font-medium text-[#0f0f0f] hover:opacity-90">
            Browse vehicles
          </Link>
          <Link href="/"
            className="rounded-[9999px] border border-[#2e2e2e] px-6 py-[10px] text-[14px] text-[#fafafa] hover:border-[#363636]">
            Back home
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  )
}

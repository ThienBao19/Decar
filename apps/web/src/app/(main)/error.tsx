'use client'

import Link from 'next/link'
import { useEffect } from 'react'

interface ErrorPageProps {
  error: Error & { digest?: string }
  reset: () => void
}

export default function MainError({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="flex flex-col items-center justify-center px-6 py-32 text-center">
      <p className="font-mono text-[12px] uppercase tracking-[1.2px] text-[#ff8a4a]">Something went wrong</p>
      <h1 className="mt-3 text-[28px] font-normal text-[#fafafa]">We could not load this page.</h1>
      <p className="mt-3 max-w-md text-[15px] text-[#898989]">
        Try again in a moment. If it keeps happening, the service may be briefly unavailable.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={reset}
          className="rounded-[9999px] bg-[#3ecf8e] px-6 py-[10px] text-[14px] font-medium text-[#0f0f0f] hover:opacity-90">
          Try again
        </button>
        <Link href="/"
          className="rounded-[9999px] border border-[#2e2e2e] px-6 py-[10px] text-[14px] text-[#fafafa] hover:border-[#363636]">
          Back home
        </Link>
      </div>
    </div>
  )
}

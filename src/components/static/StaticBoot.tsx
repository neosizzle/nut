'use client'

// installs the in-browser /api/* before any page component fetches
import '@/lib/static-demo/shim'
import { useEffect } from 'react'
import { loadStore } from '@/lib/static-demo/store'

/** The static build's banner. Its import is what turns the in-browser API on. */
export default function StaticBoot() {
  useEffect(() => {
    void loadStore().catch(() => {})
  }, [])
  return (
    <div className="static-banner" role="note">
      Static demo — runs offline in your browser. Changes stay in memory and are lost on reload.
    </div>
  )
}

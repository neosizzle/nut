'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { loadStore, storeSync, storeVersion, subscribe, type DB } from './store'

/**
 * The store for a component, re-rendering on every write. Null while loading,
 * and always null on the server and during hydration, so prerendered HTML matches.
 */
export function useStore(): DB | null {
  const v = useSyncExternalStore(subscribe, storeVersion, () => -1)
  useEffect(() => {
    void loadStore().catch(() => {})
  }, [])
  return v >= 0 ? storeSync() : null
}

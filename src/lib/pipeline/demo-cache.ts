import fs from 'node:fs/promises'
import path from 'node:path'
import { sampleFor } from '@/lib/sample-topics'
import type { StageCtx } from '@/lib/stages'
import { cachedResultFrom, checkDemoParams, validateDemoCache, type CachedAction, type DemoCache, type DemoCacheInfo } from './demo-cache-format'

export { checkDemoParams }

const caches = new Map<string, Promise<DemoCache>>()

export async function loadDemoCache(topic: string): Promise<DemoCache | null> {
  const sample = sampleFor(topic)
  if (!sample) return null
  let pending = caches.get(sample.key)
  if (!pending) {
    pending = fs.readFile(path.join(process.cwd(), 'src/lib/pipeline/demo-cache', `${sample.key}.json`), 'utf8')
      .then((text) => validateDemoCache(JSON.parse(text)))
      .catch((error) => {
        caches.delete(sample.key)
        throw new Error(`Cached research for "${sample.label}" is unavailable. Run the research capture before starting this demo.`, { cause: error })
      })
    caches.set(sample.key, pending)
  }
  return pending
}

export async function demoCacheInfo(topic: string): Promise<DemoCacheInfo | null> {
  const cache = await loadDemoCache(topic)
  return cache ? { capturedAt: cache.capturedAt, model: cache.model } : null
}

export async function cachedResearch(action: CachedAction, ctx: StageCtx) {
  const cache = await loadDemoCache(ctx.topic)
  if (!cache) return null
  return cachedResultFrom(cache, action, ctx)
}

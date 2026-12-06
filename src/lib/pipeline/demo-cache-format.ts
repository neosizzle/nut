import { z } from 'zod'
import { type Params, paramsSchema } from '@/lib/params'
import { sampleFor } from '@/lib/sample-topics'
import { STAGES, type NodeLike, type StageCtx } from '@/lib/stages'

const actionSchema = z.enum(['SEARCH', 'BREAK', 'MOCK', 'COMPARE', 'EDUCATE'])
const lineageSchema = z.array(z.object({ stage: z.enum(['IDEA', 'IMPL']), title: z.string(), paperUrl: z.string().optional() }))

export const demoCacheSchema = z.object({
  version: z.literal(1),
  sampleKey: z.string(),
  topic: z.string(),
  params: paramsSchema,
  capturedAt: z.iso.datetime(),
  model: z.string(),
  costUsd: z.number().nonnegative(),
  records: z.array(z.object({ action: actionSchema, lineage: lineageSchema, result: z.unknown() })),
})

export type DemoCache = z.infer<typeof demoCacheSchema>
export type CachedAction = z.infer<typeof actionSchema>
export type CacheLineage = z.infer<typeof lineageSchema>
export type DemoCacheInfo = Pick<DemoCache, 'capturedAt' | 'model'>

export function researchLineage(ctx: StageCtx): CacheLineage {
  return [...ctx.ancestors, ctx.node].filter((node) => node.stage === 'IDEA' || node.stage === 'IMPL').map((node: NodeLike) => {
    if (node.stage === 'IDEA') {
      const data = JSON.parse(node.data ?? '{}') as { paper?: { url?: string } }
      return { stage: 'IDEA' as const, title: node.title, paperUrl: data.paper?.url ?? '' }
    }
    return { stage: 'IMPL' as const, title: node.title }
  })
}

export function recordKey(action: CachedAction, lineage: CacheLineage) {
  return JSON.stringify([action, lineage])
}

export function checkDemoParams(cache: DemoCache, params: Params) {
  if (JSON.stringify(paramsSchema.parse(params)) !== JSON.stringify(cache.params)) {
    throw new Error('This demo replays cached research with fixed sample parameters. Start a new live project to research different settings.')
  }
}

/** The cached result for this branch. Pure, so the static demo can replay it in the browser. */
export function cachedResultFrom(cache: DemoCache, action: CachedAction, ctx: StageCtx) {
  checkDemoParams(cache, ctx.params)
  const key = recordKey(action, researchLineage(ctx))
  const record = cache.records.find((entry) => recordKey(entry.action, entry.lineage) === key)
  if (!record) throw new Error(`No cached ${action.toLowerCase()} for this research branch. Start a fresh sample demo instead of using modified research.`)
  return { result: structuredClone(record.result), info: { capturedAt: cache.capturedAt, model: cache.model } }
}

export function validateDemoCache(input: unknown): DemoCache {
  const cache = demoCacheSchema.parse(input)
  const sample = sampleFor(cache.topic)
  if (!sample || sample.key !== cache.sampleKey || JSON.stringify(cache.params) !== JSON.stringify(sample.params)) {
    throw new Error('Research cache does not match a configured demo topic and its parameters.')
  }
  const records = new Map<string, unknown>()
  for (const record of cache.records) {
    const key = recordKey(record.action, record.lineage)
    if (records.has(key)) throw new Error(`Duplicate cached branch: ${key}`)
    record.result = STAGES[record.action].schema.parse(record.result)
    records.set(key, record.result)
  }
  function result(action: CachedAction, lineage: CacheLineage) {
    const value = records.get(recordKey(action, lineage))
    if (value === undefined) throw new Error(`Missing cached ${action} for ${lineage.at(-1)?.title ?? cache.topic}`)
    return value
  }
  const search = result('SEARCH', []) as { ideas: { title: string; paper: { url: string } }[] }
  if (search.ideas.length !== sample.params.initBranch) throw new Error('Cached idea count does not match the demo.')
  for (const idea of search.ideas) {
    const lineage: CacheLineage = [{ stage: 'IDEA', title: idea.title, paperUrl: idea.paper.url }]
    result('BREAK', lineage)
    const mock = result('MOCK', lineage) as { implementations: { name: string }[] }
    if (mock.implementations.length !== sample.params.productBranch) throw new Error('Cached implementation count does not match the demo.')
    for (const impl of mock.implementations) {
      const branch: CacheLineage = [...lineage, { stage: 'IMPL', title: impl.name }]
      result('COMPARE', branch)
      result('EDUCATE', branch)
    }
  }
  const expected = 1 + sample.params.initBranch * (2 + 2 * sample.params.productBranch)
  if (cache.records.length !== expected) throw new Error('Research cache has unexpected branch records.')
  checkSources(cache.records)
  return cache
}

function checkSources(value: unknown) {
  if (Array.isArray(value)) {
    value.forEach(checkSources)
  } else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (key === 'url' && typeof item === 'string') {
        const url = new URL(item)
        if (!['http:', 'https:'].includes(url.protocol) || /(^|\.)(example\.(org|com|net))$/.test(url.hostname)) {
          throw new Error(`Invalid research source: ${item}`)
        }
      } else checkSources(item)
    }
  }
}

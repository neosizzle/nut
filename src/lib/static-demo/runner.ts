/**
 * The pipeline, run in the browser over the in-memory store. It mirrors
 * src/lib/pipeline/runner.ts, but every stage is simulated: demo topics replay
 * their cached research, anything else gets synthetic fixtures. No model calls.
 */
import { paramsSchema } from '@/lib/params'
import { sampleFor } from '@/lib/sample-topics'
import { STAGES, autoActionsFor, type Action, type NodeLike, type StageCtx } from '@/lib/stages'
import { fixtureFor, type FixtureIO } from '@/lib/pipeline/fixtures-core'
import { validateDemoCache, type DemoCache } from '@/lib/pipeline/demo-cache-format'
import type { JobEvent } from '@/lib/pipeline/jobs'
import { cacheUrl } from './snapshot'
import { byCreated, changed, deleteNodes, fileKey, hostFetch, newId, type DB, type Node } from './store'

/** How many sibling branches the cascade works on at once. */
const CONCURRENCY = 3

type Verdict = 'keep' | 'eliminate' | null

/* ------------------------------------------------------------------ job bus */

type Entry = { events: JobEvent[]; subs: Set<(e: JobEvent) => void>; closed: boolean }
const jobs = new Map<string, Entry>()

function emit(runId: string, event: JobEvent) {
  let e = jobs.get(runId)
  if (!e) jobs.set(runId, (e = { events: [], subs: new Set(), closed: false }))
  e.events.push(event)
  if (event.kind === 'done' || event.kind === 'error') e.closed = true
  for (const sub of e.subs) sub(event)
}

/** Replays a run's log so far, then follows it. */
export function subscribeRun(runId: string, fn: (e: JobEvent) => void): () => void {
  const e = jobs.get(runId)
  if (!e) {
    // runs live in memory, so a reload forgets them
    fn({ kind: 'error', text: 'This run is gone: the static demo keeps everything in memory, and the page was reloaded.' })
    return () => {}
  }
  for (const past of e.events) fn(past)
  if (e.closed) return () => {}
  e.subs.add(fn)
  return () => e.subs.delete(fn)
}

/* ------------------------------------------------------------- research cache */

const caches = new Map<string, Promise<DemoCache>>()

function loadCache(topic: string): Promise<DemoCache | null> {
  const sample = sampleFor(topic)
  if (!sample) return Promise.resolve(null)
  let pending = caches.get(sample.key)
  if (!pending) {
    pending = hostFetch(cacheUrl(sample.key))
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status))
        return res.json()
      })
      .then(validateDemoCache)
      .catch((error) => {
        caches.delete(sample.key)
        throw new Error(`Cached research for "${sample.label}" is unavailable in this build.`, { cause: error })
      })
    caches.set(sample.key, pending)
  }
  return pending
}

/* ------------------------------------------------------------- entry points */

function node(db: DB, id: string) {
  const n = db.nodes.find((x) => x.id === id)
  if (!n) throw new Error('node not found')
  return n
}

function project(db: DB, id: string) {
  const p = db.projects.find((x) => x.id === id)
  if (!p) throw new Error('project not found')
  return p
}

/** One stage, on one node. Used by the workbench for educate and build. */
export function startRun(db: DB, nodeId: string, action: Action) {
  const def = STAGES[action]
  if (!def) throw new Error(`unknown action ${action}`)
  const n = node(db, nodeId)
  if (n.stage !== def.runsOn) throw new Error(`${action} runs on ${def.runsOn}, not ${n.stage}`)
  // a demo shows the gate without enforcing it
  if (action === 'BUILD' && !project(db, n.projectId).demo) {
    if (!db.defenses.some((d) => d.nodeId === nodeId && d.status === 'passed')) {
      throw new Error('pass the defense before building')
    }
  }
  const runId = newId()
  void settle(db, runId, nodeId, async () => {
    await executeStage(db, runId, nodeId, action)
  })
  return runId
}

/** Every automatic stage at and below a node, until compare. */
export function startCascade(db: DB, nodeId: string, force = false) {
  node(db, nodeId)
  const runId = newId()
  void settle(db, runId, nodeId, () => cascade(db, runId, nodeId, force))
  return runId
}

/** Puts an eliminated node back in play and carries on to compare. */
export function restoreNode(db: DB, nodeId: string) {
  const n = node(db, nodeId)
  if (n.status !== 'eliminated') throw new Error('node is not eliminated')
  n.status = 'done'
  changed()
  return startCascade(db, nodeId, false)
}

/* ------------------------------------------------------------------- cascade */

async function cascade(db: DB, runId: string, nodeId: string, force: boolean): Promise<void> {
  const n = node(db, nodeId)

  for (const action of autoActionsFor(n.stage)) {
    const already = db.nodes.some((c) => c.parentId === nodeId && c.stage === STAGES[action].produces)
    if (already && !force) {
      emit(runId, { kind: 'status', text: `${label(n)} ${action.toLowerCase()} already done — skipped` })
      continue
    }
    const verdict = await executeStage(db, runId, nodeId, action)
    if (verdict === 'eliminate') {
      emit(runId, { kind: 'status', text: `${label(n)} eliminated — branch stops here` })
      return
    }
  }

  // descend into whatever this node just produced
  const next = db.nodes.filter(
    (c) => c.parentId === nodeId && autoActionsFor(c.stage).length > 0 && c.status !== 'eliminated',
  )
  let cursor = 0
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, next.length) }, async () => {
      while (cursor < next.length) await cascade(db, runId, next[cursor++].id, false)
    }),
  )
}

/* --------------------------------------------------------------------- stage */

async function executeStage(db: DB, runId: string, nodeId: string, action: Action): Promise<Verdict> {
  const def = STAGES[action]
  const ctx = buildContext(db, nodeId)
  const n = node(db, nodeId)
  const p = project(db, n.projectId)

  n.status = 'running'
  changed()
  emit(runId, { kind: 'status', text: `${label(n)} ${def.label.toLowerCase()} started` })

  const io: FixtureIO = {
    loadCache,
    write: def.needsWorkspace
      ? async (files) => {
          const key = fileKey(n.projectId, n.id)
          const dir = db.files.get(key) ?? new Map()
          for (const [path, body] of files) dir.set(path, { body })
          db.files.set(key, dir)
        }
      : undefined,
  }
  const data = await fixtureFor(action, ctx, (kind, text) => emit(runId, { kind, text: `${label(n)} ${text}` }), io, p.demo)

  // the project may have been deleted while the stage ran
  if (!db.nodes.includes(n)) throw new Error('the project was deleted')

  const parsed = def.schema.safeParse(data)
  if (!parsed.success) {
    throw new Error(`${action} did not match its schema: ${parsed.error.issues[0]?.message}`)
  }

  const verdict = persist(db, n, action, parsed.data, ctx)
  emit(runId, {
    kind: 'status',
    text: `${label(n)} ${def.label.toLowerCase()} done${verdict ? ` — ${verdict}` : ''}`,
  })
  return verdict
}

function persist(db: DB, n: Node, action: Action, result: unknown, ctx: StageCtx): Verdict {
  const def = STAGES[action]

  // re-running a stage replaces what it produced last time
  deleteNodes(
    db,
    db.nodes.filter((c) => c.parentId === n.id && c.stage === def.produces).map((c) => c.id),
  )

  for (const child of def.fanOut(result, ctx)) {
    db.nodes.push({
      id: newId(),
      projectId: n.projectId,
      parentId: n.id,
      stage: def.produces,
      title: child.title,
      status: 'done',
      data: JSON.stringify(child.data, null, 2),
      sessionId: null,
      createdAt: new Date(),
    })
  }

  const verdict = (def.verdict?.(result) ?? null) as Verdict
  const retained = def.retain?.(result)
  n.status = verdict === 'eliminate' ? 'eliminated' : 'done'
  // only stages that ask keep anything here — a node's own payload must survive
  if (retained !== undefined) n.data = JSON.stringify(retained, null, 2)
  changed()
  return verdict
}

/* ------------------------------------------------------------------ plumbing */

function label(n: { stage: string; title: string }) {
  return `[${n.stage === 'ROOT' ? 'root' : n.title.slice(0, 28)}]`
}

async function settle(db: DB, runId: string, nodeId: string, work: () => Promise<void>) {
  // the caller hands back the run id before any event is emitted
  await Promise.resolve()
  try {
    await work()
    emit(runId, { kind: 'done', text: 'complete · $0.0000 (offline demo)' })
  } catch (err) {
    const n = db.nodes.find((x) => x.id === nodeId)
    if (n?.status === 'running') n.status = 'error'
    changed()
    emit(runId, { kind: 'error', text: err instanceof Error ? err.message : String(err) })
  }
}

export function buildContext(db: DB, nodeId: string): StageCtx {
  const n = node(db, nodeId)
  const p = project(db, n.projectId)

  const ancestors: NodeLike[] = []
  let cursor = n.parentId
  while (cursor) {
    const parent = db.nodes.find((x) => x.id === cursor)
    if (!parent) break
    ancestors.unshift(parent)
    cursor = parent.parentId
  }

  const lineage = new Set([n.id, ...ancestors.map((a) => a.id)])
  const findings = byCreated(
    db.nodes.filter(
      (x) =>
        x.parentId !== null &&
        lineage.has(x.parentId) &&
        ['BREAK', 'COMPARE', 'EDUCATE'].includes(x.stage) &&
        x.status === 'done',
    ),
  )

  return {
    topic: p.topic,
    params: paramsSchema.parse(JSON.parse(p.params)),
    node: n,
    ancestors,
    findings,
  }
}

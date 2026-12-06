/**
 * In-process job bus. Single-user, local app — no queue service.
 * Events are buffered per run so a late SSE subscriber still sees the whole log.
 */

export type JobEvent =
  | { kind: 'log'; text: string }
  | { kind: 'tool'; text: string }
  | { kind: 'status'; text: string }
  | { kind: 'done'; text: string }
  | { kind: 'error'; text: string }

type Entry = { events: JobEvent[]; subs: Set<(e: JobEvent) => void>; closed: boolean }

const g = globalThis as unknown as { __nutJobs?: Map<string, Entry> }
const jobs: Map<string, Entry> = (g.__nutJobs ??= new Map())

function entry(runId: string): Entry {
  let e = jobs.get(runId)
  if (!e) {
    e = { events: [], subs: new Set(), closed: false }
    jobs.set(runId, e)
  }
  return e
}

export function emit(runId: string, event: JobEvent) {
  const e = entry(runId)
  e.events.push(event)
  if (event.kind === 'done' || event.kind === 'error') e.closed = true
  for (const sub of e.subs) sub(event)
}

export function subscribe(runId: string, fn: (e: JobEvent) => void): () => void {
  const e = entry(runId)
  for (const past of e.events) fn(past)
  if (e.closed) return () => {}
  e.subs.add(fn)
  return () => e.subs.delete(fn)
}

export function isClosed(runId: string) {
  return entry(runId).closed
}

const ac = ((globalThis as unknown as { __nutAbort?: Map<string, AbortController> }).__nutAbort ??=
  new Map<string, AbortController>())

export function controllerFor(runId: string) {
  const c = new AbortController()
  ac.set(runId, c)
  return c
}

export function cancel(runId: string) {
  ac.get(runId)?.abort()
  ac.delete(runId)
}

export function finish(runId: string) {
  ac.delete(runId)
}

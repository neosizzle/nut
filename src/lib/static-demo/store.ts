/**
 * The static demo's database: the build-time snapshot, loaded once into memory.
 * Writes change only this copy. Nothing is persisted, so a reload starts over.
 */
import { SNAPSHOT_URL, workspaceUrl, type Snapshot } from './snapshot'

export type Project = {
  id: string
  title: string
  topic: string
  params: string
  model: string
  demo: boolean
  shareToken: string | null
  createdAt: Date
}

export type Node = {
  id: string
  projectId: string
  parentId: string | null
  stage: string
  title: string
  status: string
  data: string | null
  sessionId: string | null
  createdAt: Date
}

export type Message = { id: string; nodeId: string; role: string; content: string; createdAt: Date }
export type Comment = { id: string; nodeId: string; author: string; body: string; createdAt: Date }

export type Defense = {
  id: string
  nodeId: string
  status: string
  questions: string
  answers: string
  current: number
  servedAt: Date
  result: string | null
  score: number | null
  error: string | null
  createdAt: Date
  finishedAt: Date | null
}

/** A workspace file: written in this session, or published with the site. */
export type FileEntry = { body: string } | { url: string }

export type DB = {
  projects: Project[]
  nodes: Node[]
  messages: Message[]
  comments: Comment[]
  defenses: Defense[]
  /** `${projectId}/${nodeId}` → path → file */
  files: Map<string, Map<string, FileEntry>>
  caches: Snapshot['caches']
  /** ids and share tokens that have a prerendered page */
  seededProjects: Set<string>
  seededTokens: Set<string>
}

/** Captured before the shim replaces it, so the store can still reach the static host. */
export const hostFetch: typeof fetch = globalThis.fetch?.bind(globalThis)

let db: DB | null = null
let pending: Promise<DB> | null = null
let version = 0
const listeners = new Set<() => void>()

const date = (s: string) => new Date(s)

function hydrate(s: Snapshot): DB {
  const files = new Map<string, Map<string, FileEntry>>()
  for (const [key, paths] of Object.entries(s.files)) {
    const [projectId, nodeId] = key.split('/')
    files.set(key, new Map(paths.map((p) => [p, { url: workspaceUrl(projectId, nodeId, p) }])))
  }
  return {
    projects: s.projects.map((p) => ({ ...p, createdAt: date(p.createdAt) })),
    nodes: s.nodes.map((n) => ({ ...n, createdAt: date(n.createdAt) })),
    messages: s.messages.map((m) => ({ ...m, createdAt: date(m.createdAt) })),
    comments: s.comments.map((c) => ({ ...c, createdAt: date(c.createdAt) })),
    defenses: s.defenses.map((d) => ({
      ...d,
      servedAt: date(d.servedAt),
      createdAt: date(d.createdAt),
      finishedAt: d.finishedAt ? date(d.finishedAt) : null,
    })),
    files,
    caches: s.caches,
    seededProjects: new Set(s.projects.map((p) => p.id)),
    seededTokens: new Set(s.projects.flatMap((p) => (p.shareToken ? [p.shareToken] : []))),
  }
}

export function loadStore(): Promise<DB> {
  if (db) return Promise.resolve(db)
  pending ??= hostFetch(SNAPSHOT_URL)
    .then((res) => {
      if (!res.ok) throw new Error(`could not load the demo data (${res.status})`)
      return res.json() as Promise<Snapshot>
    })
    .then((snapshot) => {
      db = hydrate(snapshot)
      changed()
      return db
    })
    .catch((err) => {
      pending = null
      throw err
    })
  return pending
}

/** The store if it has loaded, else null. */
export function storeSync(): DB | null {
  return db
}

/** Every write calls this, so views that read the store re-render. */
export function changed() {
  version++
  for (const fn of listeners) fn()
}

export function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** Bumped by every write; -1 until the snapshot has loaded. */
export function storeVersion() {
  return db ? version : -1
}

export function newId() {
  return `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
}

export function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(18))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Oldest first; ties keep insertion order. */
export const byCreated = <T extends { createdAt: Date }>(rows: T[]) =>
  [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())

/** Removes nodes and everything that hangs off them, like the database's cascade. */
export function deleteNodes(store: DB, ids: string[]) {
  const doomed = new Set(ids)
  for (let grew = true; grew; ) {
    grew = false
    for (const n of store.nodes) {
      if (n.parentId && doomed.has(n.parentId) && !doomed.has(n.id)) {
        doomed.add(n.id)
        grew = true
      }
    }
  }
  store.nodes = store.nodes.filter((n) => !doomed.has(n.id))
  store.messages = store.messages.filter((m) => !doomed.has(m.nodeId))
  store.comments = store.comments.filter((c) => !doomed.has(c.nodeId))
  store.defenses = store.defenses.filter((d) => !doomed.has(d.nodeId))
}

export function fileKey(projectId: string, nodeId: string) {
  return `${projectId}/${nodeId}`
}

/** A file's text, from memory or from the static host. */
export async function readFile(entry: FileEntry): Promise<string> {
  if ('body' in entry) return entry.body
  const res = await hostFetch(entry.url)
  if (!res.ok) throw new Error('unreadable')
  return res.text()
}

/** A file's bytes, from memory or from the static host. */
export async function readBytes(entry: FileEntry): Promise<Blob> {
  if ('body' in entry) return new Blob([entry.body])
  const res = await hostFetch(entry.url)
  if (!res.ok) throw new Error('unreadable')
  return res.blob()
}

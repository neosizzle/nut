/**
 * The shape of `static-demo/snapshot.json`: every row of the database at build
 * time, dates as ISO strings, plus an index of the workspace files (a static
 * host cannot list directories).
 */

export type SnapshotProject = {
  id: string
  title: string
  topic: string
  params: string
  model: string
  demo: boolean
  shareToken: string | null
  createdAt: string
}

export type SnapshotNode = {
  id: string
  projectId: string
  parentId: string | null
  stage: string
  title: string
  status: string
  data: string | null
  sessionId: string | null
  createdAt: string
}

export type SnapshotMessage = { id: string; nodeId: string; role: string; content: string; createdAt: string }

export type SnapshotComment = { id: string; nodeId: string; author: string; body: string; createdAt: string }

export type SnapshotDefense = {
  id: string
  nodeId: string
  status: string
  questions: string
  answers: string
  current: number
  servedAt: string
  result: string | null
  score: number | null
  error: string | null
  createdAt: string
  finishedAt: string | null
}

export type Snapshot = {
  version: 1
  capturedAt: string
  projects: SnapshotProject[]
  nodes: SnapshotNode[]
  messages: SnapshotMessage[]
  comments: SnapshotComment[]
  defenses: SnapshotDefense[]
  /** `${projectId}/${nodeId}` → paths of the files under workspaces/ */
  files: Record<string, string[]>
  /** sample key → when its cached research was captured, and by which model */
  caches: Record<string, { capturedAt: string; model: string }>
}

/** Where the build script puts the snapshot, and where the static site serves it. */
export const SNAPSHOT_FILE = '.static-demo/snapshot.json'
export const SNAPSHOT_URL = '/static-demo/snapshot.json'
export const cacheUrl = (sampleKey: string) => `/static-demo/cache/${sampleKey}.json`
export const workspaceUrl = (projectId: string, nodeId: string, path: string) =>
  `/workspaces/${projectId}/${nodeId}/${path.split('/').map(encodeURIComponent).join('/')}`

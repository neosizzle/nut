'use client'

import { useSearchParams } from 'next/navigation'
import { TREE_STAGES } from '@/lib/stages'
import { byCreated } from '@/lib/static-demo/store'
import { useStore } from '@/lib/static-demo/use-store'
import { MEMORY } from '@/lib/static-demo/paths'
import ShareHeader from '@/app/app/share/[token]/ShareHeader'
import ShareView from '@/app/app/share/[token]/ShareView'
import { cacheInfoFor } from './StaticProject'
import { Loading, Missing } from './Loading'

/** A shared tree, read from the in-memory store. `token` is `memory` for a link made this session. */
export default function StaticShare({ token }: { token: string }) {
  const query = useSearchParams()
  const db = useStore()
  if (!db) return <Loading />

  const shareToken = token === MEMORY ? (query.get('token') ?? '') : token
  const project = shareToken ? db.projects.find((p) => p.shareToken === shareToken) : undefined
  if (!project) return <Missing what="shared tree" />

  const nodes = byCreated(
    db.nodes.filter((n) => n.projectId === project.id && (TREE_STAGES as readonly string[]).includes(n.stage)),
  ).map((n) => ({ id: n.id, parentId: n.parentId, stage: n.stage, title: n.title, status: n.status, data: n.data, hasSession: false }))
  const ids = new Set(nodes.map((n) => n.id))
  const comments = byCreated(db.comments.filter((c) => ids.has(c.nodeId))).map((c) => ({
    ...c,
    createdAt: c.createdAt.toISOString(),
  }))

  return (
    <main>
      <ShareHeader project={project} cacheInfo={cacheInfoFor(db, project)} />
      <ShareView key={shareToken} token={shareToken} initialNodes={nodes} initialComments={comments} />
    </main>
  )
}

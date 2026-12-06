'use client'

import { useSearchParams } from 'next/navigation'
import { paramsSchema } from '@/lib/params'
import { sampleFor } from '@/lib/sample-topics'
import { byCreated, type DB } from '@/lib/static-demo/store'
import { useStore } from '@/lib/static-demo/use-store'
import { MEMORY } from '@/lib/static-demo/paths'
import type { CommentView } from '@/lib/share'
import ProjectHeader from '@/app/app/projects/[id]/ProjectHeader'
import ProjectView from '@/app/app/projects/[id]/ProjectView'
import { Loading, Missing } from './Loading'

export function cacheInfoFor(db: DB, project: { demo: boolean; topic: string }) {
  const key = project.demo ? sampleFor(project.topic)?.key : undefined
  return (key && db.caches[key]) || null
}

/** A project page, read from the in-memory store. `id` is `memory` for one created this session. */
export default function StaticProject({ id }: { id: string }) {
  const query = useSearchParams()
  const db = useStore()
  if (!db) return <Loading />

  const projectId = id === MEMORY ? (query.get('id') ?? '') : id
  const project = db.projects.find((p) => p.id === projectId)
  if (!project) return <Missing what="project" />

  const nodes = byCreated(db.nodes.filter((n) => n.projectId === project.id)).map((n) => ({
    id: n.id,
    parentId: n.parentId,
    stage: n.stage,
    title: n.title,
    status: n.status,
    data: n.data,
    hasSession: Boolean(n.sessionId),
  }))
  const ids = new Set(nodes.map((n) => n.id))
  const comments: CommentView[] = byCreated(db.comments.filter((c) => ids.has(c.nodeId))).map((c) => ({
    ...c,
    createdAt: c.createdAt.toISOString(),
  }))

  return (
    <main>
      <ProjectHeader project={project} cacheInfo={cacheInfoFor(db, project)} />
      {/* keyed so a different project starts from fresh state, like a server render would */}
      <ProjectView
        key={project.id}
        projectId={project.id}
        demo={project.demo}
        initialNodes={nodes}
        initialRunId={query.get('run') ?? undefined}
        initialComments={comments}
        initialShareToken={project.shareToken}
        initialInputs={{
          topic: project.topic,
          model: project.model,
          params: paramsSchema.parse(JSON.parse(project.params)),
        }}
      />
    </main>
  )
}

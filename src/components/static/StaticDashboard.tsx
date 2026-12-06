'use client'

import ProjectsList from '@/components/ProjectsList'
import { useStore } from '@/lib/static-demo/use-store'
import { Loading } from './Loading'

/** The dashboard, read from the in-memory store so creates and deletes show up. */
export default function StaticDashboard() {
  const db = useStore()
  if (!db) return <Loading />

  const projects = [...db.projects]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .map((p) => ({
      id: p.id,
      title: p.title,
      topic: p.topic,
      model: p.model,
      demo: p.demo,
      shared: Boolean(p.shareToken),
      nodes: db.nodes.filter((n) => n.projectId === p.id).length,
      createdAt: p.createdAt,
    }))

  return <ProjectsList projects={projects} note="static demo, changes are kept in memory only" />
}

import { notFound } from 'next/navigation'
import { prisma } from '@/lib/db'
import { paramsSchema } from '@/lib/params'
import { commentsFor } from '@/lib/share'
import { demoCacheInfo } from '@/lib/pipeline/demo-cache'
import ProjectHeader from './ProjectHeader'
import ProjectView from './ProjectView'

export const dynamic = 'force-dynamic'

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ run?: string }>
}) {
  const { id } = await params
  const { run } = await searchParams
  const project = await prisma.project.findUnique({
    where: { id },
    include: { nodes: { orderBy: { createdAt: 'asc' } } },
  })
  if (!project) notFound()

  const nodes = project.nodes.map((n) => ({
    id: n.id,
    parentId: n.parentId,
    stage: n.stage,
    title: n.title,
    status: n.status,
    data: n.data,
    hasSession: Boolean(n.sessionId),
  }))

  const comments = await commentsFor(nodes.map((n) => n.id))
  const cacheInfo = project.demo ? await demoCacheInfo(project.topic) : null

  return (
    <main>
      <ProjectHeader project={project} cacheInfo={cacheInfo} />
      <ProjectView
        projectId={project.id}
        demo={project.demo}
        initialNodes={nodes}
        initialRunId={run}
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

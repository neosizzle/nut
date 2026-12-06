import { prisma } from '@/lib/db'
import { USE_FIXTURES } from '@/lib/pipeline/fixtures'
import ProjectsList from '@/components/ProjectsList'

export const dynamic = 'force-dynamic'

export default async function Dashboard() {
  const projects = await prisma.project.findMany({
    orderBy: { createdAt: 'desc' },
    include: { _count: { select: { nodes: true } } },
  })

  return (
    <ProjectsList
      projects={projects.map((p) => ({
        id: p.id,
        title: p.title,
        topic: p.topic,
        model: p.model,
        demo: p.demo,
        shared: Boolean(p.shareToken),
        nodes: p._count.nodes,
        createdAt: p.createdAt,
      }))}
      note={USE_FIXTURES ? 'fixture mode, no model calls' : undefined}
    />
  )
}

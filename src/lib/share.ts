import { prisma } from '@/lib/db'
import { TREE_STAGES } from '@/lib/stages'

export type CommentView = { id: string; nodeId: string; author: string; body: string; createdAt: string }

export async function commentsFor(nodeIds: string[]): Promise<CommentView[]> {
  const rows = await prisma.comment.findMany({
    where: { nodeId: { in: nodeIds } },
    orderBy: { createdAt: 'asc' },
  })
  return rows.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() }))
}

/** What a share link exposes: the pipeline tree and its comments — no workbench, sessions or files. */
export async function sharedTree(token: string) {
  const project = await prisma.project.findUnique({ where: { shareToken: token } })
  if (!project) return null

  const rows = await prisma.node.findMany({
    where: { projectId: project.id, stage: { in: [...TREE_STAGES] } },
    orderBy: { createdAt: 'asc' },
  })
  const nodes = rows.map((n) => ({
    id: n.id,
    parentId: n.parentId,
    stage: n.stage,
    title: n.title,
    status: n.status,
    data: n.data,
    hasSession: false,
  }))

  return {
    project: { title: project.title, topic: project.topic, demo: project.demo },
    nodes,
    comments: await commentsFor(nodes.map((n) => n.id)),
  }
}

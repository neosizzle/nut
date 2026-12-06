import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { commentsFor } from '@/lib/share'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const nodes = await prisma.node.findMany({
    where: { projectId: id },
    orderBy: { createdAt: 'asc' },
  })
  const comments = await commentsFor(nodes.map((n) => n.id))
  return NextResponse.json({ nodes, comments })
}

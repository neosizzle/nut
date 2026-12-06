import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { sharedTree } from '@/lib/share'

export const dynamic = 'force-dynamic'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const tree = await sharedTree(token)
  if (!tree) return NextResponse.json({ error: 'link not found' }, { status: 404 })
  return NextResponse.json(tree)
}

/** A viewer comments on one node of the shared tree. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const tree = await sharedTree(token)
  if (!tree) return NextResponse.json({ error: 'link not found' }, { status: 404 })

  const body = await req.json().catch(() => ({}))
  const nodeId = String(body.nodeId ?? '')
  const author = String(body.author ?? '').trim().slice(0, 60)
  const text = String(body.body ?? '').trim().slice(0, 2000)

  if (!tree.nodes.some((n) => n.id === nodeId)) {
    return NextResponse.json({ error: 'node is not part of this tree' }, { status: 400 })
  }
  if (!author || !text) return NextResponse.json({ error: 'name and comment are required' }, { status: 400 })

  const c = await prisma.comment.create({ data: { nodeId, author, body: text } })
  return NextResponse.json({ comment: { ...c, createdAt: c.createdAt.toISOString() } })
}

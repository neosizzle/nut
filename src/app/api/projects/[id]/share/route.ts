import { NextResponse } from 'next/server'
import { randomBytes } from 'node:crypto'
import { prisma } from '@/lib/db'

/** Turns the share link on, keeping the existing token if there is one. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const project = await prisma.project.findUnique({ where: { id } })
  if (!project) return NextResponse.json({ error: 'project not found' }, { status: 404 })

  const token = project.shareToken ?? randomBytes(18).toString('base64url')
  if (!project.shareToken) await prisma.project.update({ where: { id }, data: { shareToken: token } })
  return NextResponse.json({ token })
}

/** Revokes the link. Comments already left stay on the nodes. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await prisma.project.update({ where: { id }, data: { shareToken: null } })
  return NextResponse.json({ ok: true })
}

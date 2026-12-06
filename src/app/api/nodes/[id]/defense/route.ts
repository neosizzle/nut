import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { startDefense, view } from '@/lib/pipeline/defense'

export const dynamic = 'force-dynamic'
export const maxDuration = 600

/** Every attempt on this educate node, newest first. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const rows = await prisma.defense.findMany({ where: { nodeId: id }, orderBy: { createdAt: 'desc' } })
  return NextResponse.json({ defenses: rows.map(view) })
}

/** Starts a new attempt with freshly generated questions. */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  try {
    return NextResponse.json({ defense: await startDefense(id) })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 })
  }
}

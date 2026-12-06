import { NextRequest, NextResponse } from 'next/server'
import { chat } from '@/lib/pipeline/chat'

export const maxDuration = 600

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { text } = await req.json()
  if (!text?.trim()) return NextResponse.json({ error: 'empty message' }, { status: 400 })
  try {
    const reply = await chat(id, text.trim())
    return NextResponse.json({ reply })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 })
  }
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { prisma } = await import('@/lib/db')
  const messages = await prisma.message.findMany({
    where: { nodeId: id },
    orderBy: { createdAt: 'asc' },
  })
  return NextResponse.json({ messages })
}

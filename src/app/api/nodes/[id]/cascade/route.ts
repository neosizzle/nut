import { NextRequest, NextResponse } from 'next/server'
import { startCascade } from '@/lib/pipeline/runner'

export const maxDuration = 3600

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json().catch(() => ({}))
  try {
    const runId = await startCascade(id, Boolean(body.force))
    return NextResponse.json({ runId })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 })
  }
}

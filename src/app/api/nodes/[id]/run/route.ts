import { NextRequest, NextResponse } from 'next/server'
import { startRun } from '@/lib/pipeline/runner'
import { Action } from '@/lib/stages'

export const maxDuration = 3600

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { action } = await req.json()
  try {
    const runId = await startRun(id, action as Action)
    return NextResponse.json({ runId })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 })
  }
}

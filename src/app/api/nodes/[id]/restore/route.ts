import { NextRequest, NextResponse } from 'next/server'
import { restoreNode } from '@/lib/pipeline/runner'

export const maxDuration = 3600

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  try {
    const runId = await restoreNode(id)
    return NextResponse.json({ runId })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 })
  }
}

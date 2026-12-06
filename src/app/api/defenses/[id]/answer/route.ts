import { NextRequest, NextResponse } from 'next/server'
import { answer } from '@/lib/pipeline/defense'

export const maxDuration = 600

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json().catch(() => ({}))
  try {
    const defense = await answer(id, Number(body.index), String(body.text ?? ''))
    return NextResponse.json({ defense })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 409 })
  }
}

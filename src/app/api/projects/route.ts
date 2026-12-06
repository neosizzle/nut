import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { paramsSchema, MODELS } from '@/lib/params'
import { startCascade } from '@/lib/pipeline/runner'

export async function POST(req: NextRequest) {
  const body = await req.json()
  const params = paramsSchema.parse(body.params ?? {})
  const topic = String(body.topic ?? '').trim()
  if (!topic) return NextResponse.json({ error: 'topic is required' }, { status: 400 })

  const model = MODELS.includes(body.model) ? body.model : 'sonnet'

  const project = await prisma.project.create({
    data: {
      title: body.title?.trim() || topic.slice(0, 60),
      topic,
      params: JSON.stringify(params),
      model,
      demo: body.demo === true,
      nodes: {
        create: { stage: 'ROOT', title: topic.slice(0, 60), status: 'pending' },
      },
    },
    include: { nodes: true },
  })

  // the tree builds itself from here: search -> break -> mock -> compare
  const runId = await startCascade(project.nodes[0].id)

  return NextResponse.json({ id: project.id, runId })
}

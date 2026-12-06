import { NextRequest, NextResponse } from 'next/server'
import fs from 'node:fs/promises'
import path from 'node:path'
import { prisma } from '@/lib/db'
import { MODELS, paramsSchema } from '@/lib/params'
import { WORKSPACE_ROOT } from '@/lib/pipeline/runner'
import { cancel } from '@/lib/pipeline/jobs'

/** Edits the root inputs. They take effect on the next search. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()

  const topic = String(body.topic ?? '').trim()
  if (!topic) return NextResponse.json({ error: 'topic is required' }, { status: 400 })

  const parsed = paramsSchema.safeParse(body.params ?? {})
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 })
  }
  const model = MODELS.includes(body.model) ? body.model : 'sonnet'

  const title = topic.slice(0, 60)
  await prisma.project.update({
    where: { id },
    data: { topic, title, model, params: JSON.stringify(parsed.data) },
  })
  // the root node is the topic, so keep its label in step
  await prisma.node.updateMany({
    where: { projectId: id, stage: 'ROOT' },
    data: { title },
  })

  return NextResponse.json({ ok: true })
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  // stop anything still working on this project before its rows disappear
  const running = await prisma.run.findMany({
    where: { status: 'running', node: { projectId: id } },
    select: { id: true },
  })
  running.forEach((r) => cancel(r.id))
  await prisma.project.delete({ where: { id } })
  await fs.rm(path.join(WORKSPACE_ROOT, id), { recursive: true, force: true })
  return NextResponse.json({ ok: true })
}

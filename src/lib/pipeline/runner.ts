import path from 'node:path'
import fs from 'node:fs/promises'
import { z } from 'zod'
import { query } from '@anthropic-ai/claude-agent-sdk'
import { prisma } from '@/lib/db'
import { paramsSchema } from '@/lib/params'
import { Action, NodeLike, STAGES, StageCtx, autoActionsFor } from '@/lib/stages'
import { emit, controllerFor, finish } from './jobs'
import { fixtureFor, simulated } from './fixtures'

export const WORKSPACE_ROOT = path.join(process.cwd(), 'workspaces')

export function workspaceFor(projectId: string, nodeId: string) {
  return path.join(WORKSPACE_ROOT, projectId, nodeId)
}

/** How many sibling branches the cascade works on at once. */
const CONCURRENCY = 3

type Verdict = 'keep' | 'eliminate' | null
type Outcome = { verdict: Verdict; cost: number }

/* -------------------------------------------------------------- entry points */

/** One stage, on one node. Used by the workbench for educate and build. */
export async function startRun(nodeId: string, action: Action) {
  const def = STAGES[action]
  if (!def) throw new Error(`unknown action ${action}`)

  const node = await prisma.node.findUnique({ where: { id: nodeId }, include: { project: { select: { demo: true } } } })
  if (!node) throw new Error('node not found')
  if (node.stage !== def.runsOn) throw new Error(`${action} runs on ${def.runsOn}, not ${node.stage}`)
  // a demo shows the gate without enforcing it
  if (action === 'BUILD' && !node.project.demo) {
    const passed = await prisma.defense.count({ where: { nodeId, status: 'passed' } })
    if (!passed) throw new Error('pass the defense before building')
  }

  const run = await prisma.run.create({ data: { nodeId, stage: action, status: 'running' } })
  const abort = controllerFor(run.id)

  void settle(run.id, nodeId, async () => {
    const { cost } = await executeStage(run.id, nodeId, action, abort)
    return cost
  })

  return run.id
}

/**
 * Runs every automatic stage at and below a node, in order, until compare.
 * `force` re-runs the starting node's own stages even when they already have
 * output; everything below is rebuilt from scratch either way.
 */
export async function startCascade(nodeId: string, force = false) {
  const node = await prisma.node.findUnique({ where: { id: nodeId } })
  if (!node) throw new Error('node not found')

  const run = await prisma.run.create({ data: { nodeId, stage: 'CASCADE', status: 'running' } })
  const abort = controllerFor(run.id)

  void settle(run.id, nodeId, () => cascade(run.id, nodeId, force, abort))

  return run.id
}

/**
 * Puts an eliminated node back in play and carries on from where it stopped:
 * stages that already produced output are kept, the rest run through to compare.
 */
export async function restoreNode(nodeId: string) {
  const node = await prisma.node.findUnique({ where: { id: nodeId } })
  if (!node) throw new Error('node not found')
  if (node.status !== 'eliminated') throw new Error('node is not eliminated')

  await prisma.node.update({ where: { id: nodeId }, data: { status: 'done' } })
  return startCascade(nodeId, false)
}

/* ------------------------------------------------------------------- cascade */

async function cascade(
  runId: string,
  nodeId: string,
  force: boolean,
  abort: AbortController,
): Promise<number> {
  const node = await prisma.node.findUniqueOrThrow({ where: { id: nodeId } })
  let cost = 0

  for (const action of autoActionsFor(node.stage)) {
    const already = await prisma.node.count({
      where: { parentId: nodeId, stage: STAGES[action].produces },
    })
    if (already > 0 && !force) {
      emit(runId, { kind: 'status', text: `${label(node)} ${action.toLowerCase()} already done — skipped` })
      continue
    }

    const outcome = await executeStage(runId, nodeId, action, abort)
    cost += outcome.cost
    if (outcome.verdict === 'eliminate') {
      emit(runId, { kind: 'status', text: `${label(node)} eliminated — branch stops here` })
      return cost
    }
  }

  // descend into whatever this node just produced
  const children = await prisma.node.findMany({ where: { parentId: nodeId } })
  const next = children.filter(
    (c) => autoActionsFor(c.stage).length > 0 && c.status !== 'eliminated',
  )

  const costs = await mapLimit(next, CONCURRENCY, (child) =>
    cascade(runId, child.id, false, abort),
  )
  return cost + costs.reduce((a, b) => a + b, 0)
}

/** Promise pool — keeps `limit` branches in flight at once. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>) {
  const results: R[] = new Array(items.length)
  let cursor = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const i = cursor++
      if (i >= items.length) return
      results[i] = await fn(items[i])
    }
  })
  await Promise.all(workers)
  return results
}

/* --------------------------------------------------------------------- stage */

async function executeStage(
  runId: string,
  nodeId: string,
  action: Action,
  abort: AbortController,
): Promise<Outcome> {
  const def = STAGES[action]
  const ctx = await buildContext(nodeId)
  const node = await prisma.node.findUniqueOrThrow({ where: { id: nodeId } })

  await prisma.node.update({ where: { id: nodeId }, data: { status: 'running' } })
  emit(runId, { kind: 'status', text: `${label(node)} ${def.label.toLowerCase()} started` })

  let data: unknown
  let sessionId: string | null = null
  let cost = 0

  const project = await prisma.project.findUniqueOrThrow({ where: { id: node.projectId } })

  if (simulated(project)) {
    data = await fixtureFor(
      action,
      ctx,
      (kind, text) => emit(runId, { kind, text: `${label(node)} ${text}` }),
      def.needsWorkspace ? workspaceFor(node.projectId, node.id) : undefined,
      project.demo,
    )
  } else {
    const cwd = def.needsWorkspace ? workspaceFor(node.projectId, node.id) : process.cwd()
    if (def.needsWorkspace) await fs.mkdir(cwd, { recursive: true })

    const jsonSchema = z.toJSONSchema(def.schema, { io: 'output' }) as Record<string, unknown>
    delete jsonSchema.$schema

    const q = query({
      prompt: def.prompt(ctx),
      options: {
        model: project.model,
        cwd,
        allowedTools: def.allowedTools,
        permissionMode: def.needsWorkspace ? 'acceptEdits' : 'dontAsk',
        outputFormat: { type: 'json_schema', schema: jsonSchema },
        maxBudgetUsd: def.needsWorkspace ? 3 : 1,
        abortController: abort,
      },
    })

    for await (const msg of q) {
      if (msg.type === 'system' && msg.subtype === 'init') {
        sessionId = msg.session_id
      }
      if (msg.type === 'assistant') {
        for (const block of msg.message.content) {
          if (block.type === 'text' && block.text.trim()) {
            emit(runId, { kind: 'log', text: `${label(node)} ${block.text.trim().slice(0, 400)}` })
          }
          if (block.type === 'tool_use') {
            const input = block.input as Record<string, unknown>
            const detail = input.query ?? input.url ?? input.file_path ?? input.command ?? ''
            emit(runId, {
              kind: 'tool',
              text: `${label(node)} ${block.name} ${String(detail).slice(0, 140)}`,
            })
          }
        }
      }
      if (msg.type === 'result') {
        sessionId = msg.session_id
        cost = msg.total_cost_usd ?? 0
        if (msg.subtype !== 'success') throw new Error(`${action} ended: ${msg.subtype}`)
        data = msg.structured_output
      }
    }
  }

  if (data === undefined) throw new Error(`${action} returned no structured output`)

  const parsed = def.schema.safeParse(data)
  if (!parsed.success) {
    throw new Error(`${action} did not match its schema: ${parsed.error.issues[0]?.message}`)
  }

  const verdict = await persist(nodeId, action, parsed.data, ctx, sessionId)
  emit(runId, {
    kind: 'status',
    text: `${label(node)} ${def.label.toLowerCase()} done${verdict ? ` — ${verdict}` : ''}`,
  })
  return { verdict, cost }
}

async function persist(
  nodeId: string,
  action: Action,
  result: unknown,
  ctx: StageCtx,
  sessionId: string | null,
): Promise<Verdict> {
  const def = STAGES[action]
  const node = await prisma.node.findUniqueOrThrow({ where: { id: nodeId } })

  // re-running a stage replaces what it produced last time
  await prisma.node.deleteMany({ where: { parentId: nodeId, stage: def.produces } })

  for (const child of def.fanOut(result, ctx)) {
    await prisma.node.create({
      data: {
        projectId: node.projectId,
        parentId: nodeId,
        stage: def.produces,
        title: child.title,
        status: 'done',
        data: JSON.stringify(child.data, null, 2),
        sessionId: def.produces === 'EDUCATE' ? sessionId : null,
      },
    })
  }

  const verdict = def.verdict?.(result) ?? null
  const retained = def.retain?.(result)
  await prisma.node.update({
    where: { id: nodeId },
    data: {
      status: verdict === 'eliminate' ? 'eliminated' : 'done',
      sessionId: sessionId ?? node.sessionId,
      // only stages that ask keep anything here — a node's own payload
      // (an idea, an implementation) must survive later stages running on it
      ...(retained === undefined ? {} : { data: JSON.stringify(retained, null, 2) }),
    },
  })
  return verdict
}

/* ------------------------------------------------------------------ plumbing */

function label(node: { stage: string; title: string }) {
  return `[${node.stage === 'ROOT' ? 'root' : node.title.slice(0, 28)}]`
}

/** Shared completion bookkeeping for both entry points. */
async function settle(runId: string, nodeId: string, work: () => Promise<number>) {
  try {
    const cost = await work()
    await prisma.run.update({
      where: { id: runId },
      data: { status: 'done', costUsd: cost, finishedAt: new Date() },
    })
    emit(runId, { kind: 'done', text: `complete · $${cost.toFixed(4)}` })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    await prisma.run.update({
      where: { id: runId },
      data: { status: 'error', error: message, finishedAt: new Date() },
    })
    await prisma.node.updateMany({
      where: { id: nodeId, status: 'running' },
      data: { status: 'error' },
    })
    emit(runId, { kind: 'error', text: message })
  } finally {
    finish(runId)
  }
}

export async function buildContext(nodeId: string): Promise<StageCtx> {
  const node = await prisma.node.findUniqueOrThrow({
    where: { id: nodeId },
    include: { project: true },
  })

  const ancestors: NodeLike[] = []
  let cursor = node.parentId
  while (cursor) {
    const p = await prisma.node.findUnique({ where: { id: cursor } })
    if (!p) break
    ancestors.unshift(p)
    cursor = p.parentId
  }

  const findings = await prisma.node.findMany({
    where: {
      parentId: { in: [node.id, ...ancestors.map((a) => a.id)] },
      stage: { in: ['BREAK', 'COMPARE', 'EDUCATE'] },
      status: 'done',
    },
  })

  return {
    topic: node.project.topic,
    params: paramsSchema.parse(JSON.parse(node.project.params)),
    node,
    ancestors,
    findings,
  }
}

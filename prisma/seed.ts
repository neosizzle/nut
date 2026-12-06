// Seeds a fresh project from cached real research without model calls.
import 'dotenv/config'
import { prisma } from '@/lib/db'
import { SAMPLE_TOPICS } from '@/lib/sample-topics'
import { Action, NodeLike, STAGES, StageCtx } from '@/lib/stages'
import { fixtureFor } from '@/lib/pipeline/fixtures'
import { checkDemoParams, loadDemoCache } from '@/lib/pipeline/demo-cache'

const DEMO_TITLE = 'Demo — childhood hearing screening'
const { topic: TOPIC, params } = SAMPLE_TOPICS[0]

async function contextFor(nodeId: string): Promise<StageCtx> {
  const node = await prisma.node.findUniqueOrThrow({ where: { id: nodeId } })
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
    },
  })
  return { topic: TOPIC, params, node, ancestors, findings }
}

/** One stage, fixture-backed, persisted exactly as the runner would. */
async function stage(nodeId: string, action: Action) {
  const def = STAGES[action]
  const ctx = await contextFor(nodeId)
  const data = def.schema.parse(await fixtureFor(action, ctx, () => {}, undefined, true))
  const node = await prisma.node.findUniqueOrThrow({ where: { id: nodeId } })

  const created: string[] = []
  for (const child of def.fanOut(data, ctx)) {
    const row = await prisma.node.create({
      data: {
        projectId: node.projectId,
        parentId: nodeId,
        stage: def.produces,
        title: child.title,
        status: 'done',
        data: JSON.stringify(child.data, null, 2),
      },
    })
    created.push(row.id)
  }

  const verdict = def.verdict?.(data) ?? null
  const retained = def.retain?.(data)
  await prisma.node.update({
    where: { id: nodeId },
    data: { status: verdict === 'eliminate' ? 'eliminated' : 'done', ...(retained === undefined ? {} : { data: JSON.stringify(retained) }) },
  })
  return created
}

async function main() {
  const cache = await loadDemoCache(TOPIC)
  if (!cache) throw new Error('The seed requires a configured cached sample topic.')
  checkDemoParams(cache, params)
  const project = await prisma.project.create({
    data: {
      title: DEMO_TITLE,
      topic: TOPIC,
      params: JSON.stringify(params),
      model: 'sonnet',
      demo: true,
      nodes: { create: { stage: 'ROOT', title: TOPIC, status: 'pending' } },
    },
    include: { nodes: true },
  })

  const root = project.nodes[0].id
  const survivors: string[] = []

  // the automatic half of the pipeline, pruning as it goes
  for (const idea of await stage(root, 'SEARCH')) {
    await stage(idea, 'BREAK')
    if ((await prisma.node.findUniqueOrThrow({ where: { id: idea } })).status === 'eliminated') continue

    for (const impl of await stage(idea, 'MOCK')) {
      await stage(impl, 'COMPARE')
      const row = await prisma.node.findUniqueOrThrow({ where: { id: impl } })
      if (row.status !== 'eliminated') survivors.push(impl)
    }
  }

  // one implementation carried into the workbench, so educate and chat have something
  if (survivors[0]) await stage(survivors[0], 'EDUCATE')

  const count = await prisma.node.count({ where: { projectId: project.id } })
  console.log(`seeded "${DEMO_TITLE}" — ${count} nodes, ${survivors.length} surviving implementations`)
  console.log(`  /app/projects/${project.id}`)
  console.log('  cached real research; replay uses no model calls')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())

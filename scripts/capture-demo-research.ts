import 'dotenv/config'
import fs from 'node:fs/promises'
import path from 'node:path'
import { prisma } from '@/lib/db'
import { SAMPLE_TOPICS } from '@/lib/sample-topics'
import { STAGES } from '@/lib/stages'
import { buildContext, startRun } from '@/lib/pipeline/runner'
import { subscribe } from '@/lib/pipeline/jobs'
import { researchLineage, validateDemoCache, type CachedAction, type DemoCache } from '@/lib/pipeline/demo-cache-format'

const cacheDir = path.join(process.cwd(), 'src/lib/pipeline/demo-cache')
let calls = 0
let totalCost = 0

async function capture(sample: typeof SAMPLE_TOPICS[number]) {
  const filename = path.join(cacheDir, `${sample.key}.json`)
  try {
    const existing = validateDemoCache(JSON.parse(await fs.readFile(filename, 'utf8')))
    totalCost += existing.costUsd
    calls += existing.records.length
    console.log(`Already cached: ${sample.label} ($${existing.costUsd.toFixed(4)})`)
    return
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  const project = await prisma.project.create({
    data: {
      title: `Research capture — ${sample.label}`,
      topic: sample.topic,
      params: JSON.stringify(sample.params),
      model: 'sonnet',
      demo: false,
      nodes: { create: { stage: 'ROOT', title: sample.topic, status: 'pending' } },
    },
    include: { nodes: true },
  })
  const cache: DemoCache = { version: 1, sampleKey: sample.key, topic: sample.topic, params: sample.params, capturedAt: new Date().toISOString(), model: 'sonnet', costUsd: 0, records: [] }
  console.log(`Capturing ${sample.label}: ${project.id}`)

  async function stage(nodeId: string, action: CachedAction) {
    if (calls >= 45) throw new Error('The approved 45-stage capture budget has been reached.')
    const ctx = await buildContext(nodeId)
    const lineage = researchLineage(ctx)
    calls++
    const runId = await startRun(nodeId, action)
    let unsubscribe = () => {}
    try {
      await new Promise<void>((resolve, reject) => {
        unsubscribe = subscribe(runId, (event) => {
          if (event.kind === 'tool' || event.kind === 'status') console.log(`[${calls}/45] ${event.text}`)
          if (event.kind === 'done') resolve()
          if (event.kind === 'error') reject(new Error(event.text))
        })
      })
    } finally {
      unsubscribe()
    }
    const run = await prisma.run.findUniqueOrThrow({ where: { id: runId } })
    cache.costUsd += run.costUsd ?? 0
    totalCost += run.costUsd ?? 0
    console.log(`Completed ${action}: $${(run.costUsd ?? 0).toFixed(4)}, total $${totalCost.toFixed(4)}`)
    const children = await prisma.node.findMany({ where: { parentId: nodeId, stage: STAGES[action].produces }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] })
    const payloads = children.map((child) => JSON.parse(child.data ?? 'null'))
    let result: unknown
    if (action === 'SEARCH') {
      const root = await prisma.node.findUniqueOrThrow({ where: { id: nodeId } })
      result = { ideas: payloads, searchNotes: JSON.parse(root.data ?? '{}').searchNotes }
      if (children.length !== sample.params.initBranch) throw new Error('Live search returned an unexpected idea count; stopping capture.')
    } else if (action === 'MOCK') {
      result = { implementations: payloads }
      if (children.length !== sample.params.productBranch) throw new Error('Live mock returned an unexpected product count; stopping capture.')
    } else {
      if (children.length !== 1) throw new Error(`Live ${action} returned an unexpected result count.`)
      result = payloads[0]
    }
    cache.records.push({ action, lineage, result: STAGES[action].schema.parse(result) })
    await fs.writeFile(path.join('/tmp', `atox2-${sample.key}-capture.json`), JSON.stringify(cache, null, 2))
    return children
  }

  const ideas = await stage(project.nodes[0].id, 'SEARCH')
  for (const idea of ideas) {
    await stage(idea.id, 'BREAK')
    const implementations = await stage(idea.id, 'MOCK')
    for (const impl of implementations) {
      await stage(impl.id, 'COMPARE')
      await stage(impl.id, 'EDUCATE')
    }
  }
  cache.capturedAt = new Date().toISOString()
  const validated = validateDemoCache(cache)
  await fs.writeFile(filename, `${JSON.stringify(validated, null, 2)}\n`, { flag: 'wx' })
  await prisma.project.delete({ where: { id: project.id } })
  console.log(`Saved ${filename}; removed source capture project. Cost: $${cache.costUsd.toFixed(4)}`)
}

async function main() {
  if (process.env.NUT_FIXTURES === '1') throw new Error('Real research capture requires NUT_FIXTURES to be off.')
  console.log('Real research capture: three demo topics, at most 45 calls with existing $1 stage budgets. No paid retries.')
  for (const sample of SAMPLE_TOPICS) await capture(sample)
  console.log(`Capture complete: ${calls} stages, $${totalCost.toFixed(4)} total.`)
}

main().catch((error) => {
  console.error(error)
  console.error('Capture stopped. Incomplete research projects and partial output are preserved; no synthetic cache was substituted.')
  process.exitCode = 1
}).finally(() => prisma.$disconnect())

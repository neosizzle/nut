import { query } from '@anthropic-ai/claude-agent-sdk'
import { prisma } from '@/lib/db'
import { offlineGuideReply } from './chat-offline'
import { simulated, wait } from './fixtures'
import { buildContext } from './runner'

/** Chat on an EDUCATE node, resuming its research session for live projects. */
export async function chat(nodeId: string, text: string) {
  const node = await prisma.node.findUniqueOrThrow({
    where: { id: nodeId },
    include: { project: true },
  })

  await prisma.message.create({ data: { nodeId, role: 'user', content: text } })

  if (simulated(node.project)) {
    await wait(900)
    const ctx = await buildContext(nodeId)
    const reply = offlineGuideReply(ctx, text)
    await prisma.message.create({ data: { nodeId, role: 'assistant', content: reply } })
    return reply
  }

  const prior = await prisma.message.findMany({
    where: { nodeId },
    orderBy: { createdAt: 'asc' },
  })

  // Without a session to resume (fixture mode, or a re-imported project) we
  // rebuild context from the node payload and the transcript so far.
  const prompt = node.sessionId
    ? text
    : [
        `You are helping the user understand this research finding.`,
        `Topic: ${node.project.topic}`,
        `Node: ${node.title}`,
        node.data ?? '',
        '---',
        ...prior.map((m) => `${m.role}: ${m.content}`),
      ].join('\n')

  const q = query({
    prompt,
    options: {
      model: node.project.model,
      resume: node.sessionId ?? undefined,
      forkSession: Boolean(node.sessionId),
      allowedTools: ['WebSearch', 'WebFetch'],
      permissionMode: 'dontAsk',
      maxBudgetUsd: 0.5,
    },
  })

  let reply = ''
  let sessionId = node.sessionId
  for await (const msg of q) {
    if (msg.type === 'result') {
      sessionId = msg.session_id
      if (msg.subtype === 'success') reply = msg.result
      else throw new Error(`chat ended: ${msg.subtype}`)
    }
  }

  await prisma.message.create({ data: { nodeId, role: 'assistant', content: reply } })
  // keep the forked session so the thread continues where it left off
  if (sessionId && sessionId !== node.sessionId) {
    await prisma.node.update({ where: { id: nodeId }, data: { sessionId } })
  }

  return reply
}

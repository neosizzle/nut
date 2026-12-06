// Phase 0 gate: prove the Agent SDK drives local Claude Code without an API key.
import { query } from '@anthropic-ai/claude-agent-sdk'

console.log('ANTHROPIC_API_KEY present:', Boolean(process.env.ANTHROPIC_API_KEY))

const q = query({
  prompt: 'Reply with exactly: OK',
  options: {
    model: 'haiku',
    maxTurns: 1,
    maxBudgetUsd: 0.05,
    allowedTools: [],
  },
})

for await (const msg of q) {
  if (msg.type === 'system' && msg.subtype === 'init') {
    console.log('session:', msg.session_id, '| model:', msg.model)
  }
  if (msg.type === 'result') {
    console.log('subtype:', msg.subtype)
    console.log('result :', msg.result)
    console.log('cost   : $' + (msg.total_cost_usd ?? 0).toFixed(4))
  }
}

/**
 * The offline guide that answers chat on demo and fixture projects. Pure: it
 * only reads the branch's stored notes, so the static demo can run it too.
 */
import type { StageCtx } from '@/lib/stages'
import { sampleFor, syntheticBranchFor, syntheticIdeaFor } from '@/lib/sample-topics'

/** Answers `text` from what the branch at `ctx.node` already stored. No model call. */
export function offlineGuideReply(ctx: StageCtx, text: string): string {
  const syntheticIdea = syntheticIdeaFor(ctx)
  const syntheticProduct = syntheticBranchFor(ctx)
  const synthetic = !sampleFor(ctx.topic) || !!syntheticIdea || !!syntheticProduct
  const parts = [
    `${synthetic ? 'Synthetic fixture guide' : 'Cached research guide'} — no live model call.`,
    `Topic: ${ctx.topic}\nSelected finding: ${ctx.node.title}\nOnly stored notes from this branch; no browsing or fresh verification.${syntheticIdea ? ' This idea and its products are synthetic; no parent study or research evidence exists.' : syntheticProduct ? ' This product branch is synthetic; its parent study does not validate the proposal.' : synthetic ? ' Fixture claims, numbers and links are synthetic, not research evidence.' : ''}`,
  ]

  const record = (value: unknown): Record<string, unknown> =>
    value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
  const entries = (value: unknown): unknown[] => Array.isArray(value) ? value : []
  const stored = (value: unknown): string =>
    typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : ''
  const field = (label: string, value: unknown) => stored(value) ? `${label}: ${stored(value)}` : ''
  const source = (value: unknown) => {
    const s = record(value)
    return [stored(s.title), stored(s.url), stored(s.note)].filter(Boolean).join(' — ')
  }
  const payload = (stage: string) => {
    // EDUCATE must be the selected node, never another finding in the tree.
    const n = stage === 'EDUCATE'
      ? ctx.node
      : [...ctx.ancestors].reverse().find((n) => n.stage === stage)
        ?? [...ctx.findings].sort((a, b) => a.id.localeCompare(b.id)).find((n) => n.stage === stage)
    try {
      return n?.data ? record(JSON.parse(n.data)) : {}
    } catch {
      return {}
    }
  }
  const edu = payload('EDUCATE')
  const idea = payload('IDEA')
  const impl = payload('IMPL')
  const brk = payload('BREAK')
  const cmp = payload('COMPARE')
  const evidence = record(idea.evidence)
  const paper = record(idea.paper)
  const question = text.toLowerCase()
  const terms = entries(edu.keyTerms).map(record)
  const namedTerms = terms.filter((term) => {
    const name = stored(term.term).toLowerCase()
    return name && question.includes(name)
  })
  const add = (title: string, lines: string[]) => {
    const facts = lines.filter(Boolean)
    parts.push(`${title} (stored):\n${facts.length ? facts.map((s) => `- ${s}`).join('\n') : 'No details are stored for this theme on the selected branch.'}`)
  }
  let includePaper = false

  if (/\b(overview|summary|summari[sz]e|gist)\b|what is (this|the idea)|what does (this|it) do|(?:explain|tell me about) (?:this|it|the idea|the research|the finding)|^\s*explain[.!?]?\s*$/.test(question)) {
    add('Overview', [stored(edu.laymanSummary), field('Research finding', idea.summary), field('Proposed product', impl.pitch)])
    includePaper = true
  }
  if (/\b(mechanism|evidence|paper[s]?|stud(y|ies)|result[s]?|trial|validat\w*|replicat\w*|scientific|science)\b|how does|why does|how it works|does (this|it) work/.test(question)) {
    add('Mechanism and evidence', [
      field('Mechanism', idea.mechanism), field('Advance', idea.whatIsNew), field('Maturity', syntheticIdea ? 'Synthetic — no study' : idea.maturity),
      field('Study design', evidence.design), field('Population', evidence.population),
      field('Measured result', evidence.result), field('Study limitations', evidence.limitations),
      ...entries(brk.support).map((value) => {
        const support = record(value)
        return [stored(support.claim), stored(support.evidence), source(support.source)].filter(Boolean).join(' — ')
      }),
    ])
    includePaper = true
  }
  if (/\b(term[s]?|jargon|defin\w*|meaning|mean[s]?|glossary)\b/.test(question) || namedTerms.length) {
    add('Key terms', (namedTerms.length ? namedTerms : terms).map((term) =>
      [stored(term.term), stored(term.plainMeaning)].filter(Boolean).join(': '),
    ))
    if (/\b(defin\w*|meaning|mean[s]?)\b/.test(question) && !namedTerms.length) {
      parts.push('I can only define terms already in the stored glossary; an unlisted term needs a live research session.')
    }
  }
  if (/\b(gap[s]?|limitation[s]?|uncertain\w*|unknown[s]?|risk[s]?|caveat[s]?|weakness\w*|transfer|generali[sz]\w*|open question[s]?)\b/.test(question)) {
    add('Gaps and open questions', [
      field('Study limitations', evidence.limitations),
      ...entries(brk.gaps).map((value) => {
        const gap = record(value)
        return [stored(gap.kind), stored(gap.detail), field('Severity', gap.severity),
          typeof gap.closable === 'boolean' ? `Recorded as closable: ${gap.closable ? 'yes' : 'no'}` : '',
        ].filter(Boolean).join(' — ')
      }),
      field('Population transfer', brk.transfer), field('Assessment', brk.reason),
      ...entries(edu.openQuestions).map((value) => field('Open question', value)),
    ])
    includePaper = true
  }
  if (/\b(build\w*|product[s]?|prototype|implement\w*|hardware|feature[s]?|user[s]?|mvp)\b/.test(question)) {
    add('Product proposal — not a validated outcome', [
      field('Name', impl.name), field('Pitch', impl.pitch), field('Target user', impl.targetUser),
      field('Form', impl.form), field('Hardware', impl.hardware), field('Core loop', impl.coreLoop),
      ...entries(cmp.featureSuggestions).map((value) => field('Suggested feature', value)),
      ...entries(brk.gaps).map((value) => field('Constraint to check', record(value).detail)),
      ...entries(edu.openQuestions).map((value) => field('Unresolved question', value)),
    ])
  }
  if (/\b(competitor[s]?|competition|compete\w*|market\w*|commercial\w*|alternative[s]?|locali[sz]\w*|available|availability|business)\b/.test(question)) {
    add('Competitors and market — not current availability', [
      ...entries(cmp.competitors).map((value) => {
        const rival = record(value)
        return [stored(rival.name), stored(rival.url), field('Readiness', rival.readiness),
          field('Markets', rival.markets), typeof rival.presentInTargetLocale === 'boolean'
            ? `Recorded in target locale: ${rival.presentInTargetLocale ? 'yes' : 'not confirmed'}` : '',
          stored(rival.notes),
        ].filter(Boolean).join(' — ')
      }),
      ...entries(impl.marketData).map((value) => {
        const market = record(value)
        return [stored(market.claim), stored(market.number), source(market.source)].filter(Boolean).join(' — ')
      }),
      field('Localization opportunity', cmp.localizationOpportunity), field('Assessment', cmp.reason),
    ])
  }
  if (/\b(research plan|plan|reading[s]?|read|resource[s]?|learn\w*|start|next step[s]?)\b/.test(question)) {
    add('Research plan — stored steps and time estimates', entries(edu.researchPlan)
      .map(record)
      .sort((a, b) => (typeof a.step === 'number' ? a.step : 0) - (typeof b.step === 'number' ? b.step : 0))
      .map((step) => [field('Step', step.step), stored(step.action), stored(step.resource),
        typeof step.minutes === 'number' ? `${step.minutes} minutes (stored estimate)` : '',
      ].filter(Boolean).join(' — ')),
    )
    includePaper = true
  }
  if (parts.length === 2) {
    parts.push('This limited offline guide cannot answer that question from the stored notes. It cannot generate new research or verify new claims. Try: overview, mechanism/evidence/papers, key terms, gaps/limitations, product/build, competitors/market, or research plan/readings.')
  } else if (includePaper && syntheticIdea) {
    parts.push('No original paper or citations: this idea is an intentionally invalid synthetic demonstration, not a research finding.')
  } else if (includePaper) {
    add('Original paper reference — not rechecked', [
      source(paper), field('Authors', paper.authors), field('Year', paper.year), field('Venue', paper.venue),
      paper.citations === 0 ? 'Citation count: unverified at collection, not zero.' : field('Approximate citations at collection, not a current count', paper.citations),
    ])
  }
  return parts.join('\n\n')
}

/**
 * Canned stage output for fixture mode and demo projects — no model calls and
 * no cost. Shapes match the zod schemas in src/lib/stages.ts.
 *
 * Pure: no filesystem or environment access, so the static demo can run it in
 * the browser. All IO comes in through `FixtureIO`; see fixtures.ts for the
 * server's.
 */
import { Action, StageCtx } from '@/lib/stages'
import { sampleFor, syntheticBranchFor, syntheticIdeaFor, syntheticIdeaImplementation, syntheticIdeaPayload } from '@/lib/sample-topics'
import type { Answer, Question, Scoring } from './defense-core'
import { cachedResultFrom, checkDemoParams, type CachedAction, type DemoCache } from './demo-cache-format'
import { renderSampleHtml } from './sample-build'

/** Where fixtures read cached research from and write sample builds to. */
export type FixtureIO = {
  loadCache: (topic: string) => Promise<DemoCache | null>
  /** omitted when the stage has no workspace */
  write?: (files: [path: string, body: string][]) => Promise<void>
}

const src = (title: string) => ({ title, url: 'https://example.org/paper', note: 'fixture source' })

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export type FixtureEmit = (kind: 'log' | 'tool', text: string) => void

/** What a real run streams, in the same shape: tool calls interleaved with the model thinking aloud. */
type Line = [kind: 'log' | 'tool', text: string]

function script(action: Action, ctx: StageCtx): Line[] {
  const t = ctx.topic
  const n = ctx.node.title
  const loc = ctx.params.localization
  const year = new Date().getFullYear()
  switch (action) {
    case 'SEARCH':
      return [
        ['log', `Surveying the frontier on "${t}" — preprints and peer-reviewed work, weighted to ${year - 3}–${year}.`],
        ['tool', `WebSearch ${t} systematic review meta-analysis ${year - 1}`],
        ['tool', `WebSearch ${t} randomized controlled trial`],
        ['tool', `WebFetch https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(t)}`],
        ['log', 'Found 14 candidate papers. Grouping them by mechanism rather than framing.'],
        ['tool', `WebSearch ${t} arxiv preprint ${year}`],
        ['tool', 'WebFetch https://arxiv.org/abs/fixture.00001'],
        ['log', `Collapsed to ${ctx.params.initBranch + 2} mechanisms; widening the query for independent replications.`],
        ['tool', `WebSearch ${t} replication external validation`],
        ['log', `Keeping the ${ctx.params.initBranch} strongest distinct mechanisms.`],
      ]
    case 'BREAK':
      return [
        ['log', `Stress-testing "${n}": supporting evidence first, then everything wrong with it.`],
        ['tool', `WebSearch ${n} independent replication`],
        ['tool', 'WebFetch https://scholar.google.com/scholar?cites=fixture'],
        ['log', `Citation count checked against the floor of ${ctx.params.citationCount}.`],
        ['tool', `WebSearch ${n} public dataset`],
        ...(loc
          ? ([['tool', `WebSearch ${n} ${loc} study population`]] as Line[])
          : []),
        ['log', 'Recording gaps and forming a verdict.'],
      ]
    case 'MOCK':
      return [
        ['log', `Turning "${n}" into ${ctx.params.productBranch} products with different users and form factors.`],
        ['tool', `WebSearch ${t} prevalence ${loc || 'global'} statistics`],
        ['tool', 'WebFetch https://www.who.int/data'],
        ['log', 'Sizing the demographic each implementation serves.'],
      ]
    case 'COMPARE':
      return [
        ['log', `Looking for anyone already selling "${n}".`],
        ['tool', `WebSearch ${n} app`],
        ['tool', `WebSearch ${n} startup funding`],
        ...(loc
          ? ([['tool', `WebSearch ${n} available in ${loc}`]] as Line[])
          : []),
        ['log', 'Judging readiness and locale availability for each competitor.'],
      ]
    case 'EDUCATE':
      return [
        ['log', 'Collecting everything the tree learned about this implementation.'],
        ['tool', `WebSearch ${n} plain language explainer`],
        ['log', 'Writing the three-sentence summary and ordering the research plan.'],
      ]
    case 'BUILD':
      return [
        ['tool', 'Write index.html'],
        ['tool', 'Bash open index.html'],
        ['tool', 'Write pitch.html'],
        ['tool', 'Write REPORT.md'],
        ['log', 'Prototype runs; deck advances on arrow keys.'],
      ]
  }
}

export async function fixtureFor(action: Action, ctx: StageCtx, emit: FixtureEmit, io: FixtureIO, demo = false) {
  const cachedResearch = async (a: CachedAction, c: StageCtx) => {
    const cache = await io.loadCache(c.topic)
    return cache ? cachedResultFrom(cache, a, c) : null
  }
  const syntheticIdea = demo ? syntheticIdeaFor(ctx) : undefined
  const synthetic = demo ? syntheticBranchFor(ctx) : undefined
  if (syntheticIdea) {
    checkDemoParams((await io.loadCache(ctx.topic))!, ctx.params)
    if (ctx.node.stage === 'IDEA') {
      emit('log', `Synthetic demo ${action.toLowerCase()}: invented invalid mechanism, no study or model call.`)
      await wait(900)
      if (action === 'BREAK') {
        return {
          support: [],
          gaps: [{ kind: 'conclusion', detail: syntheticIdea.reason, severity: 'high', closable: false }],
          transfer: 'Synthetic example only: no evidence exists for transfer to any population.',
          verdict: 'eliminate',
          reason: syntheticIdea.reason,
        }
      }
      if (action === 'MOCK') {
        return { implementations: [syntheticIdeaImplementation(syntheticIdea)] }
      }
      throw new Error(`Synthetic demo ideas do not support ${action.toLowerCase()}.`)
    }
    if (!synthetic) throw new Error('Unrecognized implementation under the synthetic demo idea.')
  }
  if (synthetic) {
    if (!syntheticIdea) {
      const ideaIndex = ctx.ancestors.findIndex((node) => node.stage === 'IDEA')
      await cachedResearch('MOCK', {
        ...ctx,
        node: ctx.ancestors[ideaIndex],
        ancestors: ctx.ancestors.slice(0, ideaIndex),
      })
    }
    emit('log', `Synthetic demo ${action.toLowerCase()}: intentionally invalid product example, not cached research. No model call.`)
    await wait(900)
    if (action === 'COMPARE') {
      return {
        competitors: [],
        localizationOpportunity: '',
        featureSuggestions: [],
        verdict: 'eliminate',
        reason: synthetic.reason,
      }
    }
    if (action === 'EDUCATE') {
      return {
        laymanSummary: `This is a synthetic bad-product example, not a researched implementation. ${synthetic.reason} Restoring it demonstrates the workflow, not scientific approval.`,
        researchPlan: [
          { step: 1, action: 'Identify the unsupported promise in this synthetic product', resource: 'The synthetic implementation’s pitch and core loop', minutes: 5 },
          { step: 2, action: 'Explain why the branch was eliminated', resource: 'The synthetic comparison’s rejection reason', minutes: 5 },
        ],
        keyTerms: [{ term: 'Synthetic branch', plainMeaning: 'An intentionally invalid, invented product added to demonstrate elimination and restoration.' }],
        openQuestions: ['What measurement and validation would a replacement proposal actually require?'],
      }
    }
    if (action === 'BUILD') {
      const files = io.write ? await writeSampleBuild(io.write, ctx) : []
      return {
        summary: syntheticIdea
          ? 'Synthetic rejected-idea workflow demonstration. No parent study exists and no diagnostic or prediction mechanism is implemented.'
          : 'Synthetic rejected-product workflow demonstration. The parent study does not validate this proposal; no diagnostic or prediction mechanism is implemented.',
        files,
        deckPath: 'pitch.html',
        runInstructions: 'Open index.html or pitch.html to inspect the synthetic workflow only. Do not use it for diagnosis, treatment or public-health decisions.',
      }
    }
    throw new Error(`Synthetic demo implementations do not support ${action.toLowerCase()}.`)
  }
  if (action !== 'BUILD') {
    const cached = await cachedResearch(action, ctx)
    if (cached) {
      emit('log', `Replaying real ${action.toLowerCase()} research cached on ${cached.info.capturedAt.slice(0, 10)} (${cached.info.model}).`)
      await wait(450)
      emit('log', 'Saved evidence, figures and citations replayed unchanged. No live search or model call.')
      await wait(450)
      const sample = demo ? sampleFor(ctx.topic) : undefined
      if (action === 'SEARCH' && sample) {
        const result = cached.result as { ideas: unknown[] }
        emit('log', 'Adding one clearly labelled synthetic idea to demonstrate BREAK-stage elimination. All real cached ideas are unchanged.')
        return { ...result, ideas: [...result.ideas, syntheticIdeaPayload(sample.syntheticIdea, ctx.params.language)] }
      }
      const branch = sample?.syntheticBranch
      if (action === 'MOCK' && branch?.ideaTitle === ctx.node.title) {
        const result = cached.result as { implementations: unknown[] }
        emit('log', 'Adding one clearly labelled synthetic bad-product branch to demonstrate elimination. All real cached implementations are unchanged.')
        return { ...result, implementations: [...result.implementations, structuredClone(branch.implementation)] }
      }
      return cached.result
    }
  } else {
    const cache = await io.loadCache(ctx.topic)
    if (cache) {
      checkDemoParams(cache, ctx.params)
      emit('log', 'Generating sample prototype, deck and report from cached research. This is a demonstration, not a validated medical product.')
      const files = io.write ? await writeSampleBuild(io.write, ctx) : []
      return {
        summary: 'Sample build generated from cached real research without a model call. The prototype demonstrates a workflow; it does not implement or validate the research mechanism.',
        files,
        deckPath: 'pitch.html',
        runInstructions: 'Open index.html for the sample prototype and pitch.html for the deck. Do not use the sample for diagnosis or treatment.',
      }
    }
  }
  for (const [kind, text] of script(action, ctx)) {
    emit(kind, `(synthetic fixture) ${text}`)
    await wait(350 + Math.random() * 450)
  }

  const loc = ctx.params.localization || 'the target market'

  switch (action) {
    case 'SEARCH':
      return {
        ideas: Array.from({ length: ctx.params.initBranch }, (_, i) => ({
          title: `${ctx.topic} mechanism ${i + 1}`,
          summary: `A fixture finding derived from ${ctx.topic}. It stands in for a real paper so the UI can be exercised without spending tokens.`,
          mechanism: 'A fixture mechanism — the placeholder reason the effect would exist.',
          whatIsNew: 'A fixture advance: does in software what previously needed a clinic, since 2024.',
          evidence: {
            design: i === 0 ? 'randomised controlled trial' : 'prospective cohort',
            population: `${120 + i * 40} participants, fixture cohort`,
            result: `${30 + i * 5}% improvement over control (fixture number)`,
            limitations: 'Single site, short follow-up, no blinding.',
          },
          maturity: i === 0 ? 'replicated' : 'single-study',
          paper: {
            title: `A Study of ${ctx.topic} (${i + 1})`,
            authors: 'Fixture, A. and Placeholder, B.',
            year: 2024,
            venue: 'Fixture Proceedings',
            citations: 40 + i * 13,
            url: 'https://example.org/paper',
            language: ctx.params.language,
          },
        })),
        searchNotes: 'Fixture mode: no search was performed.',
      }
    case 'BREAK':
      return {
        support: [{ claim: 'The mechanism replicates across two labs.', evidence: 'Fixture evidence.', source: src('Replication study') }],
        gaps: [
          { kind: 'dataset', detail: 'No public dataset for this population.', severity: 'medium', closable: true },
          { kind: 'citations', detail: `Below the ${ctx.params.citationCount} citation floor.`, severity: 'low', closable: false },
          ...(ctx.params.localization
            ? [{ kind: 'transfer', detail: `Never tested in ${loc}.`, severity: 'medium', closable: true }]
            : []),
        ],
        transfer: ctx.params.localization
          ? `The fixture evidence comes from elsewhere and has not been tested in ${loc}.`
          : '',
        verdict: 'keep',
        reason: 'Fixture verdict — gaps recorded, mechanism sound.',
      }
    case 'MOCK':
      return {
        implementations: Array.from({ length: ctx.params.productBranch }, (_, i) => ({
          name: `${ctx.node.title} — build ${i + 1}`,
          pitch: 'A fixture product so the tree renders with more than one branch.',
          targetUser: i === 0 ? 'students' : 'small clinics',
          form: i === 0 ? 'web app' : 'mobile app',
          hardware: 'laptop or phone',
          coreLoop: 'The user opens it, does the thing, sees the result, comes back tomorrow.',
          marketData: [{ claim: 'Addressable users', number: '1.2M', source: src('Fixture market report') }],
        })),
      }
    case 'COMPARE': {
      // prune the second implementation of each idea, so the fixture tree shows
      // what elimination looks like and `restore` has something to put back
      const doomed = /build 2$/.test(ctx.node.title)
      return {
        competitors: [
          {
            name: doomed ? 'IncumbentCorp' : 'ExistingCo',
            url: 'https://example.com',
            readiness: doomed ? 'mature' : 'shipping',
            markets: doomed ? 'global' : 'US, EU',
            presentInTargetLocale: doomed,
            notes: 'Fixture competitor.',
          },
        ],
        localizationOpportunity:
          ctx.params.localization && !doomed ? `ExistingCo does not operate in ${loc}.` : '',
        featureSuggestions: ['Offline mode', 'Local-language onboarding'],
        verdict: doomed ? 'eliminate' : 'keep',
        reason: doomed
          ? `IncumbentCorp already ships this in ${loc}.`
          : 'Fixture verdict — no competitor reaches this locale.',
      }
    }
    case 'EDUCATE':
      return {
        laymanSummary: 'This is a fixture summary. It stands in for three real sentences. Replace it by turning fixture mode off.',
        researchPlan: [
          { step: 1, action: 'Read the plain-language overview', resource: 'https://example.org/overview', minutes: 15 },
          { step: 2, action: 'Skim the original paper', resource: 'https://example.org/paper', minutes: 40 },
          { step: 3, action: 'Reproduce the core figure', resource: 'https://example.org/notebook', minutes: 90 },
        ],
        keyTerms: [{ term: 'Fixture term', plainMeaning: 'A stand-in used while building the UI.' }],
        openQuestions: ['Does this hold outside the original population?'],
      }
    case 'BUILD': {
      const files = io.write ? await writeSampleBuild(io.write, ctx) : []
      return {
        summary: files.length
          ? 'Demo build — sample prototype, pitch deck and report generated from this tree, so the download can be tried.'
          : 'Fixture build — no files were written.',
        files,
        deckPath: 'pitch.html',
        runInstructions: 'Open index.html for the prototype and pitch.html for the deck (arrow keys to advance).',
      }
    }
  }
}

/* ------------------------------------------------------------ sample build */

/* eslint-disable @typescript-eslint/no-explicit-any -- payloads are fixture-shaped JSON */
/** Self-contained files written from the tree, standing in for what a real build produces. */
async function writeSampleBuild(write: NonNullable<FixtureIO['write']>, ctx: StageCtx) {
  const idea = payload(ctx, 'IDEA')
  const impl = payload(ctx, 'IMPL')
  const brk = payload(ctx, 'BREAK')
  const cmp = payload(ctx, 'COMPARE')
  const edu = ctx.node.stage === 'EDUCATE' && ctx.node.data ? JSON.parse(ctx.node.data) : payload(ctx, 'EDUCATE')

  const syntheticIdea = syntheticIdeaFor(ctx)
  const syntheticNotice = syntheticIdea
    ? 'Synthetic rejected idea: no study exists and this proposal is not validated. '
    : syntheticBranchFor(ctx) ? 'Synthetic rejected product: its parent study does not validate this proposal. ' : ''
  const name: string = impl.name ?? ctx.node.title
  const loc = ctx.params.localization || 'the target market'
  const gaps: any[] = brk.gaps ?? []
  const rivals: any[] = cmp.competitors ?? []
  const terms: any[] = edu.keyTerms ?? []
  const open: string[] = edu.openQuestions ?? []
  const paper = idea.paper ?? {}
  const ev = idea.evidence ?? {}
  const { index, pitch } = renderSampleHtml(ctx, { idea, impl, brk, cmp, edu })

  const report = `# ${name}

${impl.pitch ?? ''}

- **Topic:** ${ctx.topic}
- **Target user:** ${impl.targetUser ?? '—'} in ${loc}
- **Form:** ${impl.form ?? '—'} on ${impl.hardware ?? '—'}

> ${syntheticNotice}Sample build: generated from the research tree without a model call. Research and citations belong to the saved tree; the prototype is only a workflow demonstration, not a validated screening tool. Do not use it for diagnosis or treatment.

## Summary

${edu.laymanSummary ?? ''}

## The research

${idea.summary ?? ''}

- **Mechanism:** ${idea.mechanism ?? '—'}
- **What is new:** ${idea.whatIsNew ?? '—'}
- **Evidence:** ${ev.design ?? '—'}, ${ev.population ?? '—'} — ${ev.result ?? '—'}
- **Limitations:** ${ev.limitations ?? '—'}
- **Maturity:** ${syntheticIdea ? 'Synthetic — no study' : idea.maturity ?? '—'}
- **Source:** ${syntheticIdea ? 'No source paper or citations; this idea is a synthetic example.' : `[${paper.title ?? 'paper'}](${paper.url ?? ''}) — ${paper.authors ?? ''}, ${paper.venue ?? ''} ${paper.year ?? ''}`}

## Gaps

${gaps.map((g) => `- **${g.kind}** (${g.severity}${g.closable ? ', closable' : ''}): ${g.detail}`).join('\n') || '- none recorded'}

${brk.transfer ? `**Transfer to ${loc}:** ${brk.transfer}\n` : ''}
## Competitors

${rivals.map((r) => `- **[${r.name}](${r.url})** — ${r.readiness}, ${r.markets}${r.presentInTargetLocale ? '' : ` (not in ${loc})`}`).join('\n') || '- none found'}

## Market evidence

${(impl.marketData ?? []).map((m: any) => `- **${m.number}:** ${m.claim} — [${m.source?.title ?? 'source'}](${m.source?.url ?? ''})${m.source?.note ? ` (${m.source.note})` : ''}`).join('\n') || '- no verified market evidence recorded'}

${cmp.localizationOpportunity ? `**Opportunity:** ${cmp.localizationOpportunity}\n` : ''}
## Key terms

${terms.map((t) => `- **${t.term}:** ${t.plainMeaning}`).join('\n') || '- —'}

## Open questions

${open.map((q) => `- ${q}`).join('\n') || '- —'}

## Running it

- \`index.html\` — the prototype; open it in a browser.
- \`pitch.html\` — the pitch deck; arrow keys or click to advance.
`

  const out: [string, string, string][] = [
    ['index.html', index, 'prototype'],
    ['pitch.html', pitch, 'slide deck'],
    ['REPORT.md', report, 'documentation'],
  ]
  await write(out.map(([file, body]) => [file, body]))
  return out.map(([p, , purpose]) => ({ path: p, purpose }))
}

/* ----------------------------------------------------------------- defense */

function payload(ctx: StageCtx, stage: string): any {
  const n = [ctx.node, ...ctx.ancestors, ...ctx.findings].find((x) => x.stage === stage)
  try {
    return n?.data ? JSON.parse(n.data) : {}
  } catch {
    return {}
  }
}

const pick = <T,>(xs: T[]): T | undefined => xs[Math.floor(Math.random() * xs.length)]

/** Drawn at random from templates over the tree, so every attempt is a different set. */
export function fixtureQuestions(ctx: StageCtx, count: number): Question[] {
  const idea = payload(ctx, 'IDEA')
  const impl = payload(ctx, 'IMPL')
  const brk = payload(ctx, 'BREAK')
  const cmp = payload(ctx, 'COMPARE')
  const edu = payload(ctx, 'EDUCATE')
  const ideaTitle = ctx.ancestors.find((a) => a.stage === 'IDEA')?.title ?? 'this finding'
  const product = impl.name ?? 'your product'
  const user = impl.targetUser ?? 'your target user'
  const loc = ctx.params.localization
  const gap = pick<any>(brk.gaps ?? [])
  const rival = pick<any>(cmp.competitors ?? [])
  const term = pick<any>(edu.keyTerms ?? [])
  const open = pick<string>(edu.openQuestions ?? [])

  const q = (question: string, focus: string, criteria: [string, number][], strongAnswer: string): Question => ({
    question,
    focus,
    seconds: pick([90, 120, 150, 180])!,
    criteria: criteria.map(([point, weight]) => ({ point, weight })),
    strongAnswer,
  })

  const pool: Question[] = [
    q(
      `In your own words, explain why "${ideaTitle}" works — the mechanism, not the application — and what would have to be false for it to stop working.`,
      'idea — mechanism',
      [
        [`explains the mechanism: ${idea.mechanism ?? 'the underlying cause of the effect'}`, 3],
        ['names a condition under which the effect would disappear', 2],
        ['keeps the scientific claim separate from the product claim', 1],
      ],
      'States the causal mechanism plainly, identifies a falsifying condition, and does not lean on the product to justify the science.',
    ),
    q(
      `The headline result is "${idea.evidence?.result ?? 'the reported effect'}" from a ${idea.evidence?.design ?? 'single study'}. How far should a sceptic trust it, and what does the study admit it does not show?`,
      'idea — evidence',
      [
        [`weighs the study design (${idea.evidence?.design ?? 'design'}) and population`, 2],
        [`cites the admitted limitations: ${idea.evidence?.limitations ?? 'its limitations'}`, 3],
        [`places it on the maturity scale (${idea.maturity ?? 'single-study'})`, 1],
      ],
      'Calibrated trust: strong points of the design, the specific limitations, and how far it has been replicated.',
    ),
    ...(gap
      ? [
          q(
            `Break recorded a ${gap.severity} ${gap.kind} gap: "${gap.detail}". How does your build handle it — work around it, measure it, or help close it?`,
            `break — ${gap.kind} gap`,
            [
              [`restates the ${gap.kind} gap accurately`, 1],
              ['commits to a concrete design choice that accounts for the gap', 3],
              [gap.closable ? 'explains how usage data could help close the gap' : 'explains why the gap cannot be closed by the product', 2],
            ],
            'Names the gap, makes a specific product decision because of it, and is honest about what remains unproven.',
          ),
        ]
      : []),
    ...(rival
      ? [
          q(
            `${rival.name} already exists (${rival.readiness}, ${rival.markets}). Why would ${user} choose ${product} instead, and which missing feature would you build first?`,
            'compare — competitors',
            [
              [`describes what ${rival.name} does and where it is available`, 1],
              [`gives a differentiation specific to ${user}`, 3],
              [`picks one feature such as ${(cmp.featureSuggestions ?? ['a missing feature'])[0]} and justifies the order`, 2],
            ],
            'Acknowledges the competitor honestly, then argues from the target user and locale rather than generic feature lists.',
          ),
        ]
      : []),
    ...(loc
      ? [
          q(
            `The evidence was gathered elsewhere. What specifically might not carry over to ${loc}, and how would your first users reveal it?`,
            'break — transfer',
            [
              [`identifies a concrete population, language or infrastructure difference in ${loc}`, 3],
              ['proposes an early signal that would reveal a transfer failure', 2],
              ['treats "never tested here" as a gap to measure, not a reason to stop', 1],
            ],
            'Specific differences, a measurable early signal, and a plan to learn from it.',
          ),
        ]
      : []),
    q(
      `Suppose your first 50 users of ${product} show no measurable improvement. Using the research, what are the two most likely reasons, and what would you change?`,
      'impl — adaptation',
      [
        ['gives a reason rooted in the mechanism or evidence, not just marketing', 3],
        [`gives a reason rooted in the core loop: ${impl.coreLoop ?? 'how the product is used'}`, 2],
        ['proposes a concrete change and how to test it', 2],
      ],
      'Diagnoses using the research and the product loop, then proposes a testable change.',
    ),
    ...(open
      ? [
          q(
            `An open question remains: "${open}". What would you tell an examiner who asks it, and what would it take to answer it?`,
            'educate — open questions',
            [
              ['admits what is unknown without overclaiming', 2],
              ['describes the study or data that would answer it', 3],
              ['explains what the build does in the meantime', 1],
            ],
            'Honest about uncertainty and specific about the evidence that would resolve it.',
          ),
        ]
      : []),
    ...(term
      ? [
          q(
            `Explain "${term.term}" to ${user} and say why it matters for ${product}.`,
            'educate — key terms',
            [
              [`plain, correct meaning: ${term.plainMeaning}`, 3],
              [`connects the term to how ${product} works`, 2],
            ],
            'A jargon-free definition tied directly to the product.',
          ),
        ]
      : []),
  ]

  return pool.sort(() => Math.random() - 0.5).slice(0, count)
}

const STOP = new Set(['about', 'which', 'their', 'there', 'would', 'could', 'should', 'explains', 'names', 'gives', 'rather', 'than', 'with', 'from', 'that', 'this', 'what', 'into'])

// crude stemming so "mechanisms" matches "mechanism" and "validating" matches "validate"
const stems = (t: string) =>
  new Set(
    t
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3 && !STOP.has(w))
      .map((w) => w.slice(0, 6)),
  )

const REASONING = /\b(because|so|therefore|since|if|unless|but|however|although|which means|leads? to|instead|evidence|risk|assum\w*|test\w*)\b/gi

/**
 * A stand-in for the model examiner. Demo trees are placeholder text, so the
 * rubric's wording can't be the bar: an answer earns credit for engaging its
 * question at length, with reasons, in the question's own terms.
 */
export function fixtureScore(questions: Question[], answers: Answer[]): Scoring {
  const scores = questions.map((q, index) => {
    const text = answers[index]?.text ?? ''
    const said = stems(text)
    if (said.size < 3) {
      return {
        index,
        score: 0,
        met: [],
        missed: q.criteria.map((c) => c.point),
        feedback: said.size ? 'Too short to show any reasoning.' : 'No answer was given.',
      }
    }

    const met: string[] = []
    const missed: string[] = []
    let got = 0
    let of = 0
    for (const c of q.criteria) {
      const keys = [...stems(c.point)]
      const hits = keys.filter((k) => said.has(k)).length
      of += c.weight
      if (hits >= Math.min(2, keys.length) || hits / Math.max(1, keys.length) >= 0.25) {
        met.push(c.point)
        got += c.weight
      } else missed.push(c.point)
    }

    const topic = stems(`${q.question} ${q.focus} ${q.strongAnswer}`)
    const onTopic = [...said].filter((w) => topic.has(w)).length
    const reasons = new Set((text.match(REASONING) ?? []).map((m) => m.toLowerCase())).size

    const depth = Math.min(1, said.size / 25)
    const relevance = Math.min(1, onTopic / 4)
    const reasoning = Math.min(1, reasons / 2)
    const rubric = of ? got / of : 0
    const score = Math.round(10 * (0.35 * depth + 0.25 * relevance + 0.2 * reasoning + 0.2 * rubric))

    const feedback =
      depth < 0.6
        ? 'Develop this further — a couple of sentences of reasoning, not a phrase.'
        : relevance < 0.5
          ? 'Stay closer to what the question asks; use its terms.'
          : reasoning < 0.5
            ? 'Say why, not just what — give the reason behind your claim.'
            : missed.length
              ? `Solid. To go further: ${missed[0]}.`
              : 'Covers every rubric point.'
    return { index, score, met, missed, feedback }
  })
  return {
    scores,
    summary:
      '(demo scoring) No model call: each answer is graded on how fully and specifically it engages its question, with reasons. A real project is graded by the model against the rubric, with the tree as ground truth.',
  }
}

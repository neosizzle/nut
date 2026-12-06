import { z } from 'zod'
import { Params, ParamsLens, paramsBrief } from './params'

export type Stage = 'ROOT' | 'IDEA' | 'BREAK' | 'MOCK' | 'IMPL' | 'COMPARE' | 'EDUCATE' | 'BUILD'

/** The six research actions, plus build. Node stages IDEA/IMPL are produced, never run. */
export type Action = 'SEARCH' | 'BREAK' | 'MOCK' | 'COMPARE' | 'EDUCATE' | 'BUILD'

export type NodeLike = {
  id: string
  stage: string
  title: string
  data: string | null
}

export type StageCtx = {
  topic: string
  params: Params
  node: NodeLike
  /** root -> parent, excluding the node itself */
  ancestors: NodeLike[]
  /** analysis nodes already attached to this node or its ancestors */
  findings: NodeLike[]
}

export type StageDef = {
  action: Action
  label: string
  /** node stage this action may be run on */
  runsOn: Stage
  /** stage of the children it produces */
  produces: Stage
  schema: z.ZodType
  allowedTools: string[]
  /** part of the automatic search -> compare cascade */
  auto: boolean
  /** writes into the project workspace */
  needsWorkspace?: boolean
  prompt: (ctx: StageCtx) => string
  /** split the structured result into child nodes */
  fanOut(data: unknown, ctx: StageCtx): { title: string; data: unknown }[]
  /** what to keep on the node itself — anything not carried by the children */
  retain?(data: unknown): unknown
  /** stage may mark its parent eliminated */
  verdict?(data: unknown): 'keep' | 'eliminate' | null
}

/* ---------------------------------------------------------------- schemas */

const source = z.object({
  title: z.string(),
  url: z.string(),
  note: z.string().describe('what this source establishes, one line'),
})

const searchSchema = z.object({
  ideas: z.array(
    z.object({
      title: z.string().describe('short name for the scientific finding, max 8 words'),
      summary: z.string().describe('what the research established, 2-3 sentences, mechanism before application'),
      mechanism: z
        .string()
        .describe('why it works — the physical, biological or computational reason, in plain terms'),
      whatIsNew: z
        .string()
        .describe('what this does that prior work could not, and roughly when that changed'),
      evidence: z.object({
        design: z.string().describe('study design, e.g. randomised trial, prospective cohort, benchmark evaluation'),
        population: z.string().describe('who or what was studied, and how many'),
        result: z.string().describe('the headline measured result, with the number and units'),
        limitations: z.string().describe('what the study itself admits it does not establish'),
      }),
      maturity: z
        .enum(['single-study', 'replicated', 'meta-analysed', 'standard-practice'])
        .describe('how far the finding has been validated beyond its original lab — early is fine, say so'),
      paper: z.object({
        title: z.string(),
        authors: z.string(),
        year: z.number(),
        venue: z.string(),
        citations: z.number().describe('approximate citation count, 0 if you could not verify one'),
        url: z.string(),
        language: z.string(),
      }),
    }),
  ),
  searchNotes: z
    .string()
    .describe('where you searched, which regions and groups the work came from, and how you deduplicated by mechanism, 2-4 sentences'),
})

const breakSchema = z.object({
  support: z.array(z.object({ claim: z.string(), evidence: z.string(), source: source.nullable() })),
  gaps: z.array(
    z.object({
      kind: z.enum(['citations', 'reproducibility', 'feasibility', 'dataset', 'conclusion', 'transfer', 'other']),
      detail: z.string(),
      severity: z.enum(['low', 'medium', 'high']),
      closable: z.boolean().describe('could building the product incentivise research that closes this gap?'),
    }),
  ),
  transfer: z
    .string()
    .describe(
      'whether this evidence carries over to the target population and where it may not; empty string if no target population was set',
    ),
  verdict: z.enum(['keep', 'eliminate']),
  reason: z.string(),
})

const mockSchema = z.object({
  implementations: z.array(
    z.object({
      name: z.string(),
      pitch: z.string().describe('one sentence, what it is and who it is for'),
      targetUser: z.string(),
      form: z.string().describe('web app, mobile app, browser extension, wearable companion, ...'),
      hardware: z.string().describe('exactly what the user must own'),
      coreLoop: z.string().describe('what the user does, step by step, in one paragraph'),
      marketData: z.array(z.object({ claim: z.string(), number: z.string(), source: source })),
    }),
  ),
})

const compareSchema = z.object({
  competitors: z.array(
    z.object({
      name: z.string(),
      url: z.string(),
      readiness: z.enum(['research-only', 'prototype', 'beta', 'shipping', 'mature']),
      markets: z.string().describe('where it is actually available'),
      presentInTargetLocale: z.boolean(),
      notes: z.string(),
    }),
  ),
  localizationOpportunity: z.string().describe('empty string if no localization target was set'),
  featureSuggestions: z.array(z.string()).describe('what every competitor is missing'),
  verdict: z.enum(['keep', 'eliminate']),
  reason: z.string(),
})

const educateSchema = z.object({
  laymanSummary: z.string().describe('exactly three sentences, no jargon'),
  researchPlan: z.array(
    z.object({
      step: z.number(),
      action: z.string().describe('one concrete thing to read or do'),
      resource: z.string().describe('url or precise reference'),
      minutes: z.number(),
    }),
  ).describe('at most 6 steps, ordered, each independently doable'),
  keyTerms: z.array(z.object({ term: z.string(), plainMeaning: z.string() })),
  openQuestions: z.array(z.string()),
})

const buildSchema = z.object({
  summary: z.string(),
  files: z.array(z.object({ path: z.string(), purpose: z.string() })),
  deckPath: z.string().describe('path to the HTML slide deck, relative to the workspace root'),
  runInstructions: z.string(),
})

/* ---------------------------------------------------------------- context */

function render(n: NodeLike): string {
  return `### ${n.stage} — ${n.title}\n${n.data ?? '(no data)'}`
}

export function context(ctx: StageCtx, lens: ParamsLens = 'product'): string {
  const parts = [
    `## Project topic\n${ctx.topic}`,
    `## Parameters\n${paramsBrief(ctx.params, lens)}`,
    `## Current node\n${render(ctx.node)}`,
  ]
  if (ctx.ancestors.length) {
    parts.push(`## Lineage\n${ctx.ancestors.map(render).join('\n\n')}`)
  }
  if (ctx.findings.length) {
    parts.push(`## Analysis already done\n${ctx.findings.map(render).join('\n\n')}`)
  }
  return parts.join('\n\n')
}

const CITE = 'Every factual claim needs a real URL you actually visited via WebSearch/WebFetch. Never invent a citation, a citation count, or a market number. If you cannot verify something, say so in the relevant field instead of guessing.'

/* ----------------------------------------------------------------- stages */

export const STAGES: Record<Action, StageDef> = {
  SEARCH: {
    action: 'SEARCH',
    label: 'Search',
    auto: true,
    runsOn: 'ROOT',
    produces: 'IDEA',
    schema: searchSchema,
    allowedTools: ['WebSearch', 'WebFetch'],
    prompt: (ctx) => `You are the SEARCH + DEDUP stage of NUT. You are surveying the global state of the art. Your output is science — findings, mechanisms, and the evidence behind them — not market research.

${context(ctx, 'frontier')}

Search the scholarly literature worldwide: arXiv, bioRxiv and medRxiv, PubMed and PMC, ACM, IEEE, Nature, Science, and journal and conference sites. Prefer primary research papers, systematic reviews and meta-analyses. Skip vendor pages, product launches, press releases, funding announcements and blog posts — they establish nothing, and later stages handle the commercial picture.

Look for the FRONTIER. Weight the last three years heavily and go to preprints where that is where the work actually is. Reach for older work only when it is still the state of the art and nothing has superseded it. Search across regions and research groups — the best result on a problem is often not from the lab or the country you thought of first — and say in your notes where the work you found came from.

For every candidate, pin down the MECHANISM: the physical, biological or computational reason the effect exists. Deduplicate on mechanism, not on wording — two papers exploiting the same mechanism are ONE finding however differently they are framed. Then search again with different phrasings until you have exactly ${ctx.params.initBranch} distinct mechanisms.

Rank candidates on the science alone:
- how strong the study design is, and how large and well-measured the effect is
- what it does that prior work could not
- whether anyone independent has reproduced it, and how far it has matured beyond its original lab

Two things are out of scope here and will be judged later. Do not weigh market size, competitors, business models or commercial readiness, and do not reject a finding for having already been commercialised — that is for mock and compare. Do not narrow the search to any country, population or health system, and do not reject a finding for being untested somewhere in particular — the break stage decides how well it transfers. Your job is to find the best science in the world on this topic.

${CITE}`,
    fanOut: (d: z.infer<typeof searchSchema>) =>
      d.ideas.map((i) => ({ title: i.title, data: i })),
    // the ideas become children; the account of where the search looked would
    // otherwise be thrown away
    retain: (d: z.infer<typeof searchSchema>) => ({ searchNotes: d.searchNotes }),
  },

  BREAK: {
    action: 'BREAK',
    label: 'Break',
    auto: true,
    runsOn: 'IDEA',
    produces: 'BREAK',
    schema: breakSchema,
    allowedTools: ['WebSearch', 'WebFetch'],
    prompt: (ctx) => `You are the BREAK stage of NUT. Your job is adversarial: support the finding with evidence, then find everything wrong with it. The search stage looked for the best science in the world and was told nothing about where it would be used. You are the stage that asks whether it holds up, and whether it carries over.

${context(ctx, 'transfer')}

Do all three parts honestly:
1. SUPPORT — what does the literature actually establish? Cite it.
2. GAPS — hunt for: citation counts below ${ctx.params.citationCount}, no independent reproduction, infeasibility under the hardware constraint, missing or unavailable datasets, conclusions the data does not support, and single-lab results.
3. TRANSFER — ${
      ctx.params.localization
        ? `this is where localization enters. The evidence was gathered somewhere; the target population is ${ctx.params.localization}. Work out whether it carries over, and be specific about what differs: study population, language, environment, available equipment, infrastructure, local standards of practice, regulation. Record anything that does not carry over as a gap of kind "transfer". A finding simply never tested in ${ctx.params.localization} is a transfer gap, NOT a disqualification — nobody having tried it there is part of why this is worth building.`
        : 'no target population was set, so judge generalisability on its own terms: who would this fail for, and why? Leave the transfer field empty.'
    }

Then give a verdict. ${ctx.params.gapsAllowed ? 'Because gaps are allowed, only eliminate on a fatal flaw — a mechanism that does not work, or one that breaks the hardware constraint. A thin evidence base, or an untested population, is a recorded gap and not an elimination.' : 'Eliminate if any gap is material.'}

${CITE}`,
    fanOut: (d: z.infer<typeof breakSchema>) => [
      { title: `Break — ${d.verdict} (${d.gaps.length} gaps)`, data: d },
    ],
    verdict: (d: z.infer<typeof breakSchema>) => d.verdict,
  },

  MOCK: {
    action: 'MOCK',
    label: 'Mock',
    auto: true,
    runsOn: 'IDEA',
    produces: 'IMPL',
    schema: mockSchema,
    allowedTools: ['WebSearch', 'WebFetch'],
    prompt: (ctx) => `You are the MOCK stage of NUT. Turn one research idea into ${ctx.params.productBranch} genuinely different product implementations.

${context(ctx)}

Different means different user, different form factor, or different moment of use — not three skins of one app. For each, find real market data with sources: size of the demographic it serves, documented impact of the underlying intervention, willingness to pay if you can find it.

${ctx.params.goodHardwareOnly ? 'Every implementation must run on hardware a normal person already owns.' : ''}

${CITE}`,
    fanOut: (d: z.infer<typeof mockSchema>) =>
      d.implementations.map((i) => ({ title: i.name, data: i })),
  },

  COMPARE: {
    action: 'COMPARE',
    label: 'Compare',
    auto: true,
    runsOn: 'IMPL',
    produces: 'COMPARE',
    schema: compareSchema,
    allowedTools: ['WebSearch', 'WebFetch'],
    prompt: (ctx) => `You are the COMPARE stage of NUT. Find who already sells this and decide whether that kills the idea.

${context(ctx)}

Search for real commercial products, app-store listings, and funded startups in this space. For each, judge how ready it actually is — a research demo and a shipping product are not the same competitor.

${
  ctx.params.localization
    ? `The target locale is ${ctx.params.localization}. For every competitor, establish whether it is genuinely available there: language, payment, regulation, cultural fit, distribution. A mature product that does not reach ${ctx.params.localization} is NOT a competitor — record it as the localization opportunity and keep the idea.`
    : 'There is no localization target, so a mature, widely available competitor is a real reason to eliminate.'
}

Then list features every existing product is missing — things that would make this version better, not merely different.

${CITE}`,
    fanOut: (d: z.infer<typeof compareSchema>) => [
      { title: `Compare — ${d.competitors.length} competitors, ${d.verdict}`, data: d },
    ],
    verdict: (d: z.infer<typeof compareSchema>) => d.verdict,
  },

  EDUCATE: {
    action: 'EDUCATE',
    label: 'Educate',
    auto: false,
    runsOn: 'IMPL',
    produces: 'EDUCATE',
    schema: educateSchema,
    allowedTools: ['WebSearch', 'WebFetch'],
    prompt: (ctx) => `You are the EDUCATE stage of NUT. The user is about to build this. They must understand the research first, so they can adapt, fix, and defend what they build.

${context(ctx)}

Produce:
1. A three-sentence summary a smart person with no background in this field would understand. No jargon, no hedging.
2. A research plan of AT MOST 6 steps that takes them from knowing nothing to being able to defend this idea. Each step is one concrete thing to read or do, with a real link and an honest time estimate. Order matters: step 1 must be approachable, not the original paper.
3. The key terms they will hit, in plain language.
4. The questions still open — what they will not know even after the plan.

${CITE}`,
    fanOut: (d: z.infer<typeof educateSchema>) => [
      { title: 'Educate — summary & research plan', data: d },
    ],
  },

  BUILD: {
    action: 'BUILD',
    label: 'Build',
    auto: false,
    runsOn: 'EDUCATE',
    produces: 'BUILD',
    schema: buildSchema,
    allowedTools: ['Read', 'Write', 'Edit', 'Bash', 'Glob', 'Grep', 'WebSearch', 'WebFetch'],
    needsWorkspace: true,
    prompt: (ctx) => `You are the BUILD stage of NUT. Everything below has been researched and validated. Build it.

${context(ctx)}

Write into the current working directory (it is an empty, isolated workspace — never write outside it):

1. A working prototype. Keep it runnable with one command and as few dependencies as possible. A single-file HTML page or a small Node/Python script beats a framework here. It must actually run.

2. pitch.html — the pitch deck, as an HTML slide deck in ONE self-contained file:
   - one \`<section class="slide">\` per slide, exactly one visible at a time
   - all CSS and JS inline. No CDNs, no external fonts, no network requests of any kind: it must work opened straight from disk with no internet
   - navigation by left/right arrow keys, by on-screen previous/next buttons, and by swipe; a "n / total" counter
   - slides sized to fill the viewport, legible at 1280x720 for presenting and still readable on a phone; honour \`prefers-color-scheme\`
   - put the speaker's point in the slide, not a paragraph: a headline and a few lines or figures each
   - cover, in order: the problem, who has it, the research and what its evidence actually shows, the product, the competitors and what they miss, what is still unproven, the ask
   Report its filename in \`deckPath\`.

3. REPORT.md — the documentation report, in markdown: what the research says, what was built, which gaps remain open, and every source used.

Build the prototype first and verify it runs. Then open pitch.html and confirm the deck advances before you finish — a deck whose navigation is broken is worse than no deck.`,
    fanOut: (d: z.infer<typeof buildSchema>) => [
      { title: `Build — ${d.files.length} files`, data: d },
    ],
  },
}

/** Every action defined for this node stage, in pipeline order. */
function actionsFor(stage: string): Action[] {
  return (Object.keys(STAGES) as Action[]).filter((a) => STAGES[a].runsOn === stage)
}

/** The actions the cascade runs by itself: search, break, mock, compare. */
export function autoActionsFor(stage: string): Action[] {
  return actionsFor(stage).filter((a) => STAGES[a].auto)
}

/** Node stages the tree renders; educate and build live in the workbench. */
export const TREE_STAGES = ['ROOT', 'IDEA', 'BREAK', 'IMPL', 'COMPARE'] as const

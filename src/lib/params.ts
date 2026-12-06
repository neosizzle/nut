import { z } from 'zod'

/** The tuning knobs from the brief. Every one of them lands in a prompt, not in code. */
export const paramsSchema = z.object({
  /** Treat "exists elsewhere but not here" as innovation, not competition. Empty = off. */
  localization: z.string().default(''),
  /** Language of papers the search may draw on. */
  language: z.string().default('english'),
  /** Keep ideas whose research still has clear gaps — the build may incentivise the research. */
  gapsAllowed: z.boolean().default(true),
  /** Only solutions that run on consumer hardware (pc, mobile, browser, fitbit...). */
  goodHardwareOnly: z.boolean().default(true),
  /** How many distinct ideas the search must end up with. */
  initBranch: z.number().int().min(1).max(8).default(3),
  /** How many product implementations to mock per idea. */
  productBranch: z.number().int().min(1).max(5).default(2),
  /** Minimum citation count for a paper to count as supporting evidence. */
  citationCount: z.number().int().min(0).default(10),
})

export type Params = z.infer<typeof paramsSchema>

export const defaultParams: Params = paramsSchema.parse({})

export const MODELS = ['sonnet', 'opus', 'haiku'] as const

/**
 * How a stage should read the parameters.
 * - `frontier` — the search stage. Looking for the global state of the art, so
 *   it is told nothing about the target locale at all.
 * - `transfer` — the break stage, where localization enters: does this evidence
 *   carry over to the target population?
 * - `product` — mock onwards, where localization is a question of competition.
 */
export type ParamsLens = 'frontier' | 'transfer' | 'product'

/** Renders the params as prompt-ready constraints for a stage's lens. */
export function paramsBrief(p: Params, lens: ParamsLens = 'product'): string {
  return [
    `- Papers must be published in: ${p.language}.`,
    citationLine(p, lens),
    p.goodHardwareOnly
      ? '- HARDWARE CONSTRAINT: only keep solutions that run on consumer hardware a normal person owns (laptop, phone, web browser, consumer wearable, consumer webcam). Reject anything needing lab equipment, clinical devices, or datacentre-scale compute at inference time.'
      : '- Hardware is unconstrained; specialised equipment is acceptable.',
    p.gapsAllowed
      ? '- GAPS ALLOWED: an idea whose research still has open gaps (thin reproduction, missing dataset, small n) is KEPT, not eliminated. Record the gap precisely — building into a gap can incentivise the research that closes it.'
      : '- GAPS NOT ALLOWED: eliminate ideas whose evidence has material gaps.',
    localizationLine(p, lens),
  ]
    .filter(Boolean)
    .join('\n')
}

function citationLine(p: Params, lens: ParamsLens): string {
  if (lens === 'frontier') {
    // a citation floor and a hunt for the frontier pull in opposite directions
    return `- ${p.citationCount} citations is the bar for calling a result well-established. Work from the last year or two sits below it by arithmetic, not by weakness: keep it, record its real citation count, and note that it is too recent to have accumulated any.`
  }
  return `- Minimum citation count for a paper to count as strong evidence: ${p.citationCount}.`
}

function localizationLine(p: Params, lens: ParamsLens): string | null {
  // the search stage is deliberately locale-blind; localization enters at break
  if (lens === 'frontier') return null

  if (!p.localization) {
    return lens === 'transfer'
      ? '- No target population; judge generalisability on its own terms.'
      : '- No localization target; judge novelty globally.'
  }

  return lens === 'transfer'
    ? `- TARGET POPULATION: "${p.localization}". Judge EXTERNAL VALIDITY, not market share: does the evidence transfer? Study population, language, environment, equipment and local standards of practice all differ between places. A finding established elsewhere but never tested in ${p.localization} is a recorded transfer gap — not a reason to eliminate it.`
    : `- LOCALIZATION: the target locale is "${p.localization}". A product that exists in another market but is absent, untranslated, or culturally mismatched for this locale is NOT a competitor — it is the opportunity. Treat re-implementation for this locale as genuine innovation.`
}

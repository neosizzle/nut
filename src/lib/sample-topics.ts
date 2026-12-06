import { defaultParams, paramsSchema } from './params'
import type { StageCtx } from './stages'

export const SAMPLE_TOPICS = [
  {
    key: 'childhood-hearing-loss',
    topic: 'low-cost screening for childhood hearing loss',
    label: 'Childhood hearing loss',
    presentation: {
      theme: 'hearing',
      eyebrow: 'HEARING · CARE CONCEPT',
      headline: 'Small sounds.\nThoughtful care.',
      visualLabel: 'Illustrative sound waves — no hearing measurement',
      workflow: [
        ['Explore the setup', 'Preview the proposed listening environment and hardware. No tones or hearing test are performed.'],
        ['Walk through the concept', 'Explore how the proposed listening workflow fits together. All interactions are demonstrations.'],
        ['Review the evidence', 'Separate supervised research findings from unvalidated home-screening assumptions.'],
        ['Consider the next step', 'Review the proposed follow-up pathway. No referral or appointment is created.'],
      ],
    },
    syntheticIdea: {
      title: 'Synthetic demo — hearing inferred from screen colour',
      mechanism: 'Synthetic invalid mechanism: the phone’s chosen screen colour supposedly reveals hearing thresholds, without an acoustic stimulus, hearing sensor or participant response.',
      reason: 'Synthetic BREAK elimination: screen colour is not a measurement of hearing. This invented mechanism collects no hearing information, so building a product cannot validate the claimed test.',
    },
    syntheticBranch: {
      ideaTitle: 'Smartphone pure-tone audiometry for school screening',
      implementation: {
        name: 'Synthetic demo — silent hearing test',
        pitch: 'Synthetic bad idea: certify a child’s hearing from a silent phone screen without playing tones or collecting responses.',
        targetUser: 'Parents of school-age children (fictional product example).',
        form: 'Synthetic mobile app',
        hardware: 'A phone with its speaker disabled and no headphones or hearing sensor.',
        coreLoop: 'Synthetic example only: the parent opens a silent screen and the app invents a hearing result. No hearing measurement is collected. This intentionally invalid proposal demonstrates pruning, not a real study or usable screening product.',
        marketData: [],
      },
      reason: 'Synthetic demo elimination: without an acoustic stimulus or a measured response, this proposal cannot perform the hearing test it promises. The parent study does not validate this fictional product.',
    },
    params: paramsSchema.parse({ ...defaultParams, localization: 'Malaysia', initBranch: 2, productBranch: 2 }),
  },
  {
    key: 'smartphone-retinopathy',
    topic: 'detecting diabetic retinopathy from smartphone photos',
    label: 'Diabetic retinopathy',
    presentation: {
      theme: 'retina',
      eyebrow: 'VISION · REVIEW CONCEPT',
      headline: 'A new perspective\non eye care.',
      visualLabel: 'Abstract retina illustration — not a patient image or AI result',
      workflow: [
        ['Explore image capture', 'Preview the imaging setup described by the proposal. No camera access or image upload is required.'],
        ['Inspect the review concept', 'Explore an abstract review interface. No image is analyzed or graded.'],
        ['Understand the evidence', 'Review study endpoints, device constraints and validation gaps. No diagnostic score is generated.'],
        ['Preview follow-up', 'Explore the proposed review and referral pathway. No clinical decision or referral is produced.'],
      ],
    },
    syntheticIdea: {
      title: 'Synthetic demo — retinal diagnosis from filenames',
      mechanism: 'Synthetic invalid mechanism: an arbitrary image filename supposedly diagnoses retinal disease while the image pixels, retinal anatomy and clinical observations are never examined.',
      reason: 'Synthetic BREAK elimination: arbitrary filenames contain no measured retinal information. Renaming the same file would change the invented diagnosis without any clinical change, invalidating the mechanism.',
    },
    syntheticBranch: {
      ideaTitle: 'CNN grading of lens-adapter smartphone fundus images',
      implementation: {
        name: 'Synthetic demo — selfie-only retina diagnosis',
        pitch: 'Synthetic bad idea: promise a definitive retinal diagnosis from an ordinary face selfie, without retinal imaging or validation.',
        targetUser: 'Adults seeking a retinal check (fictional product example).',
        form: 'Synthetic selfie app',
        hardware: 'An ordinary front-facing phone camera with no fundus-imaging optics.',
        coreLoop: 'Synthetic example only: the user takes a face selfie and receives an invented definitive retina diagnosis. The app skips retinal capture, clinical validation and referral safeguards. This intentionally invalid proposal demonstrates pruning and must not be used for diagnosis.',
        marketData: [],
      },
      reason: 'Synthetic demo elimination: the cited mechanism grades retinal images captured with fundus optics, not ordinary face selfies. No evidence validates the fictional app’s definitive diagnostic claim.',
    },
    params: paramsSchema.parse({ ...defaultParams, localization: 'Malaysia', initBranch: 3, productBranch: 2 }),
  },
  {
    key: 'community-dengue',
    topic: 'early warning of dengue outbreaks from community reports',
    label: 'Dengue early warning',
    presentation: {
      theme: 'dengue',
      eyebrow: 'COMMUNITY · SIGNAL CONCEPT',
      headline: 'Connected communities.\nConsidered signals.',
      visualLabel: 'Illustrative neighbourhood — not live case data or a forecast',
      workflow: [
        ['Explore the community view', 'Inspect an illustrative neighbourhood layout. It contains no actual case locations.'],
        ['Preview the signal flow', 'Explore how the proposed reports could enter the workflow. No personal or health information is collected.'],
        ['Review uncertainty', 'Consider reporting bias, validation and the limits of nowcasting. No outbreak prediction is generated.'],
        ['Consider a response', 'Preview the proposed community follow-up. No alert is sent or public-health decision made.'],
      ],
    },
    syntheticIdea: {
      title: 'Synthetic demo — dengue forecast from random numbers',
      mechanism: 'Synthetic invalid mechanism: unconditioned random numbers supposedly predict exact future dengue cases without case reports, environmental observations, training data or a fitted model.',
      reason: 'Synthetic BREAK elimination: random output with no disease observations or fitted relationship provides no dengue-specific information. The claimed exact forecast has no evidential mechanism.',
    },
    syntheticBranch: {
      ideaTitle: 'Search and social-media activity leads reported dengue cases',
      implementation: {
        name: 'Synthetic demo — guaranteed outbreak oracle',
        pitch: 'Synthetic bad idea: guarantee exact future dengue outbreaks from a single anonymous fever report, with no uncertainty or validation.',
        targetUser: 'Neighbourhood committees (fictional product example).',
        form: 'Synthetic community-alert web app',
        hardware: 'A phone browser; no confirmed case data or validated prediction model.',
        coreLoop: 'Synthetic example only: one anonymous fever report triggers a guaranteed outbreak date and location. The app ignores other fever causes, reporting bias and prediction uncertainty. This intentionally invalid proposal demonstrates pruning, not a real public-health forecast.',
        marketData: [],
      },
      reason: 'Synthetic demo elimination: one unverified fever report cannot justify a guaranteed future dengue outbreak. The cached nowcasting research does not establish this fictional prediction or its certainty.',
    },
    params: paramsSchema.parse({ ...defaultParams, localization: 'Malaysia', language: 'english, malay', initBranch: 2, productBranch: 2 }),
  },
]

export function sampleFor(topic: string) {
  return SAMPLE_TOPICS.find((sample) => sample.topic === topic.trim())
}

export const SYNTHETIC_PAPER_TITLE = 'Synthetic example — no study'
type SyntheticIdea = (typeof SAMPLE_TOPICS)[number]['syntheticIdea']

export function syntheticIdeaPayload(idea: SyntheticIdea, language: string) {
  return {
    title: idea.title,
    summary: 'An invented, intentionally invalid idea added only to demonstrate BREAK-stage elimination. No scientific study supports it.',
    mechanism: idea.mechanism,
    whatIsNew: 'No scientific advance: this is a synthetic demonstration, not research.',
    evidence: {
      design: 'No study — synthetic demonstration',
      population: 'No participants or dataset',
      result: 'No measured results',
      limitations: idea.reason,
    },
    maturity: 'single-study',
    paper: {
      title: SYNTHETIC_PAPER_TITLE,
      authors: 'No authors — synthetic example',
      year: 0,
      venue: 'No publication — synthetic example',
      citations: 0,
      url: '',
      language,
    },
  }
}

export function syntheticIdeaImplementation(idea: SyntheticIdea) {
  return {
    name: `${idea.title} — restored product`,
    pitch: 'Synthetic workflow example based on an eliminated, invalid idea; not a validated product.',
    targetUser: 'Demo reviewers only; not patients or public-health decision makers.',
    form: 'Synthetic workflow demonstration',
    hardware: 'A phone or laptop for demonstrating the interface only.',
    coreLoop: `Synthetic example: inspect the rejected mechanism, ${idea.mechanism} No diagnosis or forecast is implemented. Restoring the branch is not scientific approval.`,
    marketData: [],
  }
}

export function syntheticIdeaFor(ctx: StageCtx) {
  const idea = sampleFor(ctx.topic)?.syntheticIdea
  return idea && [...ctx.ancestors, ctx.node].some((node) => node.stage === 'IDEA' && node.title === idea.title)
    ? idea
    : undefined
}

export function syntheticBranchFor(ctx: StageCtx) {
  const lineage = [...ctx.ancestors, ctx.node]
  const idea = syntheticIdeaFor(ctx)
  if (idea) {
    const implementation = syntheticIdeaImplementation(idea)
    return lineage.some((node) => node.stage === 'IMPL' && node.title === implementation.name)
      ? { ideaTitle: idea.title, implementation, reason: idea.reason }
      : undefined
  }
  const branch = sampleFor(ctx.topic)?.syntheticBranch
  return branch
    && lineage.some((node) => node.stage === 'IDEA' && node.title === branch.ideaTitle)
    && lineage.some((node) => node.stage === 'IMPL' && node.title === branch.implementation.name)
    ? branch
    : undefined
}

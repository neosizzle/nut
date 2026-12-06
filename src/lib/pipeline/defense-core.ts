/**
 * The defense's rules, shapes and view. Pure, so the static demo can run a
 * defense in the browser; defense.ts adds the database and the model examiner.
 */
import { z } from 'zod'

export const QUESTION_COUNT = 4
/** Percent of the total needed to unlock build. */
export const PASS_MARK = 60
export const MIN_SECONDS = 60
export const MAX_SECONDS = 240
/** Network slack on top of each question's timer before an answer counts as late. */
export const GRACE_MS = 10_000
export const MAX_ANSWER = 5000

/* ---------------------------------------------------------------- schemas */

export const questionsSchema = z.object({
  questions: z.array(
    z.object({
      question: z.string().describe('one subjective question that needs reasoning, not recall'),
      focus: z.string().describe('the part of the tree it tests, e.g. "break — dataset gap"'),
      seconds: z.number().describe(`time allowed to answer, ${MIN_SECONDS}-${MAX_SECONDS}`),
      criteria: z
        .array(
          z.object({
            point: z.string().describe('one thing a strong answer must say or do, grounded in the tree'),
            weight: z.number().describe('1 to 3'),
          }),
        )
        .describe('3 to 5 rubric criteria'),
      strongAnswer: z.string().describe('what a strong answer covers, 2-4 sentences'),
    }),
  ),
})

export type Question = z.infer<typeof questionsSchema>['questions'][number]

export const scoreSchema = z.object({
  scores: z.array(
    z.object({
      index: z.number(),
      score: z.number().describe('0-10 against the rubric'),
      met: z.array(z.string()).describe('criteria points the answer satisfied, copied verbatim'),
      missed: z.array(z.string()).describe('criteria points the answer did not satisfy, copied verbatim'),
      feedback: z.string().describe('one or two specific sentences'),
    }),
  ),
  summary: z.string().describe('overall judgement, 2-3 sentences'),
})

export type Scoring = z.infer<typeof scoreSchema>

export type Answer = { text: string; late: boolean }

/* ------------------------------------------------------------------- views */

export type DefenseView = {
  id: string
  status: string
  total: number
  passMark: number
  createdAt: string
  /** only while active — the rubric stays on the server */
  current: { index: number; question: string; focus: string; seconds: number; remaining: number } | null
  score: number | null
  error: string | null
  summary: string | null
  /** only once finished — the rubric is revealed with the grades */
  review:
    | {
        question: string
        focus: string
        criteria: Question['criteria']
        strongAnswer: string
        answer: string
        late: boolean
        score: number
        met: string[]
        missed: string[]
        feedback: string
      }[]
    | null
}

/** The columns of a Defense row that the view reads. */
export type DefenseRowLike = {
  id: string
  status: string
  questions: string
  answers: string
  current: number
  servedAt: Date
  result: string | null
  score: number | null
  error: string | null
  createdAt: Date
}

export function view(d: DefenseRowLike): DefenseView {
  const questions: Question[] = JSON.parse(d.questions)
  const answers: Answer[] = JSON.parse(d.answers)
  const result: Scoring | null = d.result ? JSON.parse(d.result) : null
  const q = questions[d.current]

  return {
    id: d.id,
    status: d.status,
    total: questions.length,
    passMark: PASS_MARK,
    createdAt: d.createdAt.toISOString(),
    current:
      d.status === 'active' && q
        ? {
            index: d.current,
            question: q.question,
            focus: q.focus,
            seconds: q.seconds,
            remaining: Math.round(q.seconds - (Date.now() - d.servedAt.getTime()) / 1000),
          }
        : null,
    score: d.score,
    error: d.error,
    summary: result?.summary ?? null,
    review: result
      ? questions.map((qq, i) => {
          const s = result.scores.find((x) => x.index === i)
          return {
            question: qq.question,
            focus: qq.focus,
            criteria: qq.criteria,
            strongAnswer: qq.strongAnswer,
            answer: answers[i]?.text ?? '',
            late: answers[i]?.late ?? false,
            score: s?.score ?? 0,
            met: s?.met ?? [],
            missed: s?.missed ?? [],
            feedback: s?.feedback ?? '',
          }
        })
      : null,
  }
}

/* ----------------------------------------------------------------- scoring */

/** Caps the set at QUESTION_COUNT and keeps every timer within bounds. */
export function clampQuestions(questions: Question[]): Question[] {
  return questions
    .slice(0, QUESTION_COUNT)
    .map((q) => ({ ...q, seconds: Math.round(Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, q.seconds))) }))
}

/** Whether an answer given now to the question served at `servedAt` is past its timer. */
export function isLate(question: Question, servedAt: Date) {
  return Date.now() - servedAt.getTime() > question.seconds * 1000 + GRACE_MS
}

/**
 * Applies the timer to the grader's scores and totals them. The timer is the
 * gate: a late answer earns nothing whatever the grader thought.
 */
export function finalizeScoring(result: Scoring, questions: Question[], answers: Answer[]) {
  result.scores = questions.map((_, i) => {
    const s = result.scores.find((x) => x.index === i) ?? { index: i, score: 0, met: [], missed: [], feedback: '' }
    const clamped = Math.min(10, Math.max(0, s.score))
    return answers[i]?.late
      ? { ...s, score: 0, feedback: `Submitted after the timer ran out. ${s.feedback}`.trim() }
      : { ...s, score: clamped }
  })
  const total = Math.round((result.scores.reduce((a, s) => a + s.score, 0) / (questions.length * 10)) * 100)
  return { result, total, status: total >= PASS_MARK ? 'passed' : 'failed' }
}

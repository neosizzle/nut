/**
 * The static demo's /api/*: the same routes and response shapes as
 * src/app/api, answered in the browser from the in-memory store.
 */
import { MODELS, paramsSchema } from '@/lib/params'
import { TREE_STAGES, type Action } from '@/lib/stages'
import { offlineGuideReply } from '@/lib/pipeline/chat-offline'
import { fixtureQuestions, fixtureScore, wait } from '@/lib/pipeline/fixtures-core'
import {
  MAX_ANSWER,
  QUESTION_COUNT,
  clampQuestions,
  finalizeScoring,
  isLate,
  view,
  type Answer,
  type Question,
} from '@/lib/pipeline/defense-core'
import type { CommentView } from '@/lib/share'
import { buildContext, restoreNode, startCascade, startRun } from './runner'
import {
  byCreated,
  changed,
  deleteNodes,
  fileKey,
  loadStore,
  newId,
  randomToken,
  readFile,
  type DB,
} from './store'

export type ApiResult = { status: number; json: unknown }

type Body = Record<string, unknown>
type Handler = (db: DB, params: string[], body: Body, url: URL) => Promise<ApiResult> | ApiResult

const ok = (json: unknown): ApiResult => ({ status: 200, json })
const fail = (status: number, error: string): ApiResult => ({ status, json: { error } })
const message = (err: unknown) => (err instanceof Error ? err.message : String(err))

/* ---------------------------------------------------------------- helpers */

function commentsFor(db: DB, nodeIds: string[]): CommentView[] {
  const ids = new Set(nodeIds)
  return byCreated(db.comments.filter((c) => ids.has(c.nodeId))).map((c) => ({
    ...c,
    createdAt: c.createdAt.toISOString(),
  }))
}

function sharedTree(db: DB, token: string) {
  const project = db.projects.find((p) => p.shareToken === token)
  if (!project) return null
  const nodes = byCreated(
    db.nodes.filter((n) => n.projectId === project.id && (TREE_STAGES as readonly string[]).includes(n.stage)),
  ).map((n) => ({
    id: n.id,
    parentId: n.parentId,
    stage: n.stage,
    title: n.title,
    status: n.status,
    data: n.data,
    hasSession: false,
  }))
  return {
    project: { title: project.title, topic: project.topic, demo: project.demo },
    nodes,
    comments: commentsFor(db, nodes.map((n) => n.id)),
  }
}

/* ----------------------------------------------------------------- routes */

const createProject: Handler = (db, _, body) => {
  const parsed = paramsSchema.safeParse(body.params ?? {})
  if (!parsed.success) return fail(400, parsed.error.issues[0]?.message ?? 'invalid parameters')
  const topic = String(body.topic ?? '').trim()
  if (!topic) return fail(400, 'topic is required')
  const model = (MODELS as readonly unknown[]).includes(body.model) ? String(body.model) : 'sonnet'
  const title = typeof body.title === 'string' ? body.title.trim() : ''

  const id = newId()
  const rootId = newId()
  const now = new Date()
  db.projects.push({
    id,
    title: title || topic.slice(0, 60),
    topic,
    params: JSON.stringify(parsed.data),
    model,
    demo: body.demo === true,
    shareToken: null,
    createdAt: now,
  })
  db.nodes.push({
    id: rootId,
    projectId: id,
    parentId: null,
    stage: 'ROOT',
    title: topic.slice(0, 60),
    status: 'pending',
    data: null,
    sessionId: null,
    createdAt: now,
  })
  changed()
  // the tree builds itself from here: search -> break -> mock -> compare
  return ok({ id, runId: startCascade(db, rootId) })
}

const patchProject: Handler = (db, [id], body) => {
  const topic = String(body.topic ?? '').trim()
  if (!topic) return fail(400, 'topic is required')
  const parsed = paramsSchema.safeParse(body.params ?? {})
  if (!parsed.success) return fail(400, parsed.error.issues[0]?.message ?? 'invalid parameters')
  const project = db.projects.find((p) => p.id === id)
  if (!project) return fail(404, 'project not found')

  project.topic = topic
  project.title = topic.slice(0, 60)
  project.model = (MODELS as readonly unknown[]).includes(body.model) ? String(body.model) : 'sonnet'
  project.params = JSON.stringify(parsed.data)
  // the root node is the topic, so keep its label in step
  for (const n of db.nodes) if (n.projectId === id && n.stage === 'ROOT') n.title = project.title
  changed()
  return ok({ ok: true })
}

const deleteProject: Handler = (db, [id]) => {
  db.projects = db.projects.filter((p) => p.id !== id)
  deleteNodes(db, db.nodes.filter((n) => n.projectId === id).map((n) => n.id))
  for (const key of [...db.files.keys()]) if (key.startsWith(`${id}/`)) db.files.delete(key)
  changed()
  return ok({ ok: true })
}

const tree: Handler = (db, [id]) => {
  const nodes = byCreated(db.nodes.filter((n) => n.projectId === id))
  return ok({ nodes, comments: commentsFor(db, nodes.map((n) => n.id)) })
}

/** Turns the share link on, keeping the existing token if there is one. */
const shareOn: Handler = (db, [id]) => {
  const project = db.projects.find((p) => p.id === id)
  if (!project) return fail(404, 'project not found')
  project.shareToken ??= randomToken()
  changed()
  return ok({ token: project.shareToken })
}

/** Revokes the link. Comments already left stay on the nodes. */
const shareOff: Handler = (db, [id]) => {
  const project = db.projects.find((p) => p.id === id)
  if (!project) return fail(404, 'project not found')
  project.shareToken = null
  changed()
  return ok({ ok: true })
}

const files: Handler = async (db, [id], _, url) => {
  const q = url.searchParams
  const nodeId = q.get('node')
  // only a build's own folder is browsable here; the zip and raw links are handled in the page
  if (!nodeId) return fail(400, 'pick a build')
  if (q.has('zip') || q.has('raw') || q.has('download')) return fail(400, 'served by the page in the static demo')
  const dir = db.files.get(fileKey(id, nodeId))

  const wanted = q.get('path')
  if (wanted) {
    const entry = dir?.get(wanted)
    if (!entry) return fail(404, 'unreadable')
    try {
      return ok({ path: wanted, content: await readFile(entry) })
    } catch {
      return fail(404, 'unreadable')
    }
  }
  return ok({ files: [...(dir?.keys() ?? [])].sort() })
}

const getShare: Handler = (db, [token]) => {
  const t = sharedTree(db, token)
  return t ? ok(t) : fail(404, 'link not found')
}

const postComment: Handler = (db, [token], body) => {
  const t = sharedTree(db, token)
  if (!t) return fail(404, 'link not found')
  const nodeId = String(body.nodeId ?? '')
  const author = String(body.author ?? '').trim().slice(0, 60)
  const text = String(body.body ?? '').trim().slice(0, 2000)
  if (!t.nodes.some((n) => n.id === nodeId)) return fail(400, 'node is not part of this tree')
  if (!author || !text) return fail(400, 'name and comment are required')

  const c = { id: newId(), nodeId, author, body: text, createdAt: new Date() }
  db.comments.push(c)
  changed()
  return ok({ comment: { ...c, createdAt: c.createdAt.toISOString() } })
}

const getChat: Handler = (db, [id]) =>
  ok({ messages: byCreated(db.messages.filter((m) => m.nodeId === id)) })

const postChat: Handler = async (db, [id], body) => {
  const text = String(body.text ?? '').trim()
  if (!text) return fail(400, 'empty message')
  if (!db.nodes.some((n) => n.id === id)) return fail(500, 'node not found')
  db.messages.push({ id: newId(), nodeId: id, role: 'user', content: text, createdAt: new Date() })
  changed()
  await wait(900)
  const reply = offlineGuideReply(buildContext(db, id), text)
  db.messages.push({ id: newId(), nodeId: id, role: 'assistant', content: reply, createdAt: new Date() })
  changed()
  return ok({ reply })
}

const getDefenses: Handler = (db, [id]) =>
  ok({ defenses: byCreated(db.defenses.filter((d) => d.nodeId === id)).reverse().map(view) })

const startDefense: Handler = async (db, [id]) => {
  const n = db.nodes.find((x) => x.id === id)
  if (!n) return fail(400, 'node not found')
  if (n.stage !== 'EDUCATE') return fail(400, 'defend an educated implementation')

  await wait(1200)
  const questions = clampQuestions(fixtureQuestions(buildContext(db, id), QUESTION_COUNT))
  if (questions.length === 0) return fail(400, 'no questions were generated')

  // starting over abandons whatever attempt was still open
  const now = new Date()
  for (const d of db.defenses) {
    if (d.nodeId === id && d.status === 'active') Object.assign(d, { status: 'failed', error: 'abandoned', finishedAt: now })
  }
  const d = {
    id: newId(),
    nodeId: id,
    status: 'active',
    questions: JSON.stringify(questions),
    answers: '[]',
    current: 0,
    servedAt: now,
    result: null,
    score: null,
    error: null,
    createdAt: now,
    finishedAt: null,
  }
  db.defenses.push(d)
  changed()
  return ok({ defense: view(d) })
}

const answer: Handler = async (db, [id], body) => {
  const d = db.defenses.find((x) => x.id === id)
  const index = Number(body.index)
  if (!d) return fail(409, 'defense not found')
  if (d.status !== 'active') return fail(409, 'this defense is no longer open')
  if (index !== d.current) return fail(409, 'that is not the current question')

  const questions: Question[] = JSON.parse(d.questions)
  const answers: Answer[] = JSON.parse(d.answers)
  answers.push({ text: String(body.text ?? '').trim().slice(0, MAX_ANSWER), late: isLate(questions[index], d.servedAt) })

  const last = index + 1 >= questions.length
  d.answers = JSON.stringify(answers)
  d.current = index + 1
  if (last) d.status = 'scoring'
  else d.servedAt = new Date()
  changed()

  if (last) {
    await wait(1500)
    const final = finalizeScoring(fixtureScore(questions, answers), questions, answers)
    Object.assign(d, {
      result: JSON.stringify(final.result),
      score: final.total,
      status: final.status,
      finishedAt: new Date(),
    })
    changed()
  }
  return ok({ defense: view(d) })
}

const run =
  (start: (db: DB, id: string, body: Body) => string): Handler =>
  (db, [id], body) => {
    try {
      return ok({ runId: start(db, id, body) })
    } catch (err) {
      return fail(400, message(err))
    }
  }

const ROUTES: [method: string, pattern: RegExp, handler: Handler][] = [
  ['POST', /^\/api\/projects$/, createProject],
  ['PATCH', /^\/api\/projects\/([^/]+)$/, patchProject],
  ['DELETE', /^\/api\/projects\/([^/]+)$/, deleteProject],
  ['GET', /^\/api\/projects\/([^/]+)\/tree$/, tree],
  ['POST', /^\/api\/projects\/([^/]+)\/share$/, shareOn],
  ['DELETE', /^\/api\/projects\/([^/]+)\/share$/, shareOff],
  ['GET', /^\/api\/projects\/([^/]+)\/files$/, files],
  ['GET', /^\/api\/share\/([^/]+)$/, getShare],
  ['POST', /^\/api\/share\/([^/]+)$/, postComment],
  ['GET', /^\/api\/nodes\/([^/]+)\/chat$/, getChat],
  ['POST', /^\/api\/nodes\/([^/]+)\/chat$/, postChat],
  ['GET', /^\/api\/nodes\/([^/]+)\/defense$/, getDefenses],
  ['POST', /^\/api\/nodes\/([^/]+)\/defense$/, startDefense],
  ['POST', /^\/api\/defenses\/([^/]+)\/answer$/, answer],
  ['POST', /^\/api\/nodes\/([^/]+)\/cascade$/, run((db, id, b) => startCascade(db, id, Boolean(b.force)))],
  ['POST', /^\/api\/nodes\/([^/]+)\/restore$/, run((db, id) => restoreNode(db, id))],
  ['POST', /^\/api\/nodes\/([^/]+)\/run$/, run((db, id, b) => startRun(db, id, b.action as Action))],
]

export async function handleApi(method: string, url: URL, body: Body): Promise<ApiResult> {
  const db = await loadStore()
  for (const [m, pattern, handler] of ROUTES) {
    const match = url.pathname.match(pattern)
    if (match && m === method) {
      try {
        return await handler(db, match.slice(1).map(decodeURIComponent), body, url)
      } catch (err) {
        return fail(500, message(err))
      }
    }
  }
  return fail(404, `${method} ${url.pathname} is not available in the static demo`)
}

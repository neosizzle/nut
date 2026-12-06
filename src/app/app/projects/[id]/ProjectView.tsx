'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import { Params } from '@/lib/params'
import { TREE_STAGES, autoActionsFor } from '@/lib/stages'
import ProjectFields from '@/components/ProjectFields'
import { ResearchTree, Detail, TreeNode } from '@/components/Tree'
import Comments from '@/components/Comments'
import type { CommentView } from '@/lib/share'
import { STATIC_DEMO } from '@/lib/static-demo/flag'
import { shareHref } from '@/lib/static-demo/paths'
import { downloadZip, fileHref } from '@/lib/static-demo/files'
import Defense from './Defense'

export type ProjectInputs = { topic: string; model: string; params: Params }

type RunEvent = { kind: string; text: string }

/* ------------------------------------------------------------------- runner */

/** Posts to a run endpoint and streams its events. One per component, so the
 *  tree's cascade and the workbench's runs never share a log. */
function useRunner(onSettled: () => void) {
  const [events, setEvents] = useState<RunEvent[]>([])
  const [running, setRunning] = useState(false)

  const attach = useCallback(
    (runId: string) => {
      setRunning(true)
      const es = new EventSource(`/api/runs/${runId}/stream`)
      es.onmessage = (m) => {
        const event: RunEvent = JSON.parse(m.data)
        setEvents((e) => [...e, event])
        if (event.kind === 'done' || event.kind === 'error') {
          es.close()
          setRunning(false)
          onSettled()
        }
      }
      es.onerror = () => {
        es.close()
        setRunning(false)
        onSettled()
      }
    },
    [onSettled],
  )

  const start = useCallback(
    async (url: string, body: unknown = {}) => {
      setEvents([{ kind: 'status', text: 'starting…' }])
      setRunning(true)
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = await res.json()
      if (!res.ok) {
        setEvents((e) => [...e, { kind: 'error', text: json.error }])
        setRunning(false)
        return
      }
      onSettled()
      attach(json.runId)
    },
    [attach, onSettled],
  )

  return { events, running, start, attach }
}

function Log({ events, running }: { events: RunEvent[]; running: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.scrollTo(0, ref.current.scrollHeight)
  }, [events])
  if (events.length === 0) return null
  return (
    <div className="log" ref={ref}>
      <div className="head">
        <span className={`dot ${running ? 'running' : events.at(-1)?.kind === 'error' ? 'error' : 'done'}`} />
        {running ? 'Running' : 'Run log'}
        <span className="faint">· {events.length} events</span>
      </div>
      {events.map((e, i) => (
        <div key={i} className={`line ${e.kind === 'error' ? 'error' : ''}`}>
          <span className={`kind k-${e.kind}`}>{e.kind}</span>
          <span>{e.text}</span>
        </div>
      ))}
    </div>
  )
}

/* --------------------------------------------------------------------- shell */

const PROGRESS = [
  { stage: 'IDEA', label: 'Search' },
  { stage: 'BREAK', label: 'Break' },
  { stage: 'IMPL', label: 'Mock' },
  { stage: 'COMPARE', label: 'Compare' },
  { stage: 'EDUCATE', label: 'Educate' },
  { stage: 'BUILD', label: 'Build' },
]

function Progress({ nodes, busy }: { nodes: TreeNode[]; busy: boolean }) {
  const counts = PROGRESS.map((p) => nodes.filter((n) => n.stage === p.stage).length)
  const next = counts.findIndex((c) => c === 0)
  return (
    <div className="stepper">
      {PROGRESS.map((p, i) => {
        const done = counts[i] > 0
        const active = busy && i === next
        return (
          <div key={p.stage} className={`s ${done ? 'done' : ''} ${active ? 'active' : ''}`}>
            <div className="n">
              {String(i + 1).padStart(2, '0')}
              {done && ` · ${counts[i]}`}
            </div>
            <div className="t">{p.label}</div>
          </div>
        )
      })}
    </div>
  )
}

export default function ProjectView({
  projectId,
  demo,
  initialNodes,
  initialRunId,
  initialInputs,
  initialComments,
  initialShareToken,
}: {
  projectId: string
  demo: boolean
  initialNodes: TreeNode[]
  initialRunId?: string
  initialInputs: ProjectInputs
  initialComments: CommentView[]
  initialShareToken: string | null
}) {
  const [nodes, setNodes] = useState(initialNodes)
  const [comments, setComments] = useState(initialComments)
  const [shareToken, setShareToken] = useState(initialShareToken)

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}/tree`)
    const json = await res.json()
    setNodes(
      json.nodes.map((n: TreeNode & { sessionId: string | null }) => ({
        ...n,
        hasSession: Boolean(n.sessionId),
      })),
    )
    setComments(json.comments ?? [])
  }, [projectId])

  const cascade = useRunner(refresh)
  const manual = useRunner(refresh)

  // a project created a moment ago is already cascading — pick up its stream
  const attached = useRef(false)
  useEffect(() => {
    if (initialRunId && !attached.current) {
      attached.current = true
      cascade.attach(initialRunId)
    }
  }, [initialRunId, cascade])

  // keep the tree honest while work is in flight, including after a reload
  const busy = cascade.running || manual.running || nodes.some((n) => n.status === 'running')
  // a shared tree can gain comments at any time
  useEffect(() => {
    if (!busy && !shareToken) return
    const t = setInterval(refresh, busy ? 3000 : 10000)
    return () => clearInterval(t)
  }, [busy, shareToken, refresh])

  return (
    <>
      <Progress nodes={nodes} busy={busy} />
      <Share projectId={projectId} token={shareToken} onToken={setShareToken} />
      <Pipeline
        projectId={projectId}
        nodes={nodes}
        comments={comments}
        inputs={initialInputs}
        runner={cascade}
        busy={busy}
      />
      <hr style={{ margin: '48px 0' }} />
      <Workbench projectId={projectId} demo={demo} nodes={nodes} runner={manual} busy={busy} />
    </>
  )
}

/* ------------------------------------------------------------------ pipeline */

type Runner = ReturnType<typeof useRunner>

function Pipeline({
  projectId,
  nodes,
  comments,
  inputs,
  runner,
  busy,
}: {
  projectId: string
  nodes: TreeNode[]
  comments: CommentView[]
  inputs: ProjectInputs
  runner: Runner
  busy: boolean
}) {
  const visible = nodes.filter((n) => (TREE_STAGES as readonly string[]).includes(n.stage))
  const [selected, setSelected] = useState<string>('')
  const node = visible.find((n) => n.id === selected) ?? visible.find((n) => !n.parentId)
  const counts: Record<string, number> = {}
  for (const c of comments) counts[c.nodeId] = (counts[c.nodeId] ?? 0) + 1

  return (
    <section>
      <div className="section-title">
        <span className="num">01</span>
        <h2>Research tree</h2>
      </div>
      <p className="muted">
        Search → break → mock → compare runs on its own, and prunes as it goes. Pick any node to re-run everything below
        it.
      </p>

      <div className="split">
        <ResearchTree nodes={visible} selected={node?.id ?? ''} onSelect={setSelected} counts={counts} />

        <div className="panel">
          {!node ? (
            <p className="muted">Nothing here yet.</p>
          ) : (
            <div key={node.id} className="detail">
              <div className="detail-head">
                <span className="badge stage" data-stage={node.stage} style={{ marginTop: 6 }}>
                  {node.stage}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h2>{node.title}</h2>
                  <span className="row faint small" style={{ gap: 6 }}>
                    <span
                      className={`dot ${node.status === 'running' ? 'running' : node.status === 'done' ? 'done' : node.status === 'error' || node.status === 'eliminated' ? 'error' : ''}`}
                    />
                    {node.status}
                  </span>
                </div>
              </div>

              {node.stage === 'ROOT' ? (
                <RootEditor
                  projectId={projectId}
                  rootId={node.id}
                  inputs={inputs}
                  hasTree={nodes.some((n) => n.stage === 'IDEA')}
                  runner={runner}
                  busy={busy}
                />
              ) : (
                <div className="row">
                  {node.status === 'eliminated' ? (
                    <button
                      className="primary sm"
                      disabled={busy}
                      onClick={() => runner.start(`/api/nodes/${node.id}/restore`)}
                    >
                      Restore &amp; continue to compare
                    </button>
                  ) : autoActionsFor(node.stage).length > 0 ? (
                    <button
                      className="sm"
                      disabled={busy}
                      onClick={() => runner.start(`/api/nodes/${node.id}/cascade`, { force: true })}
                    >
                      ↻ Re-run everything below this
                    </button>
                  ) : (
                    <span className="faint small">This node is a result — nothing to run on it.</span>
                  )}
                </div>
              )}

              <Log events={runner.events} running={runner.running} />
              <div style={{ height: 8 }} />
              <Detail node={node} />
              {comments.some((c) => c.nodeId === node.id) && (
                <Comments comments={comments.filter((c) => c.nodeId === node.id)} />
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

/** The root inputs. Editing them changes what every later stage is told, so a
 *  re-search rebuilds the tree from the new topic and parameters. */
function RootEditor({
  projectId,
  rootId,
  inputs,
  hasTree,
  runner,
  busy,
}: {
  projectId: string
  rootId: string
  inputs: ProjectInputs
  hasTree: boolean
  runner: Runner
  busy: boolean
}) {
  const router = useRouter()
  const [topic, setTopic] = useState(inputs.topic)
  const [model, setModel] = useState(inputs.model)
  const [params, setParams] = useState(inputs.params)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const dirty =
    topic !== inputs.topic ||
    model !== inputs.model ||
    JSON.stringify(params) !== JSON.stringify(inputs.params)

  const locked = busy || saving || !topic.trim()

  async function save() {
    setSaving(true)
    setError('')
    const res = await fetch(`/api/projects/${projectId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic, model, params }),
    })
    const json = await res.json().catch(() => ({}))
    setSaving(false)
    if (!res.ok) {
      setError(json.error ?? 'could not save')
      return false
    }
    router.refresh()
    return true
  }

  async function research() {
    if (hasTree && !confirm('Re-searching discards every idea below and builds a new tree. Continue?')) {
      return
    }
    if (dirty && !(await save())) return
    runner.start(`/api/nodes/${rootId}/cascade`, { force: true })
  }

  return (
    <>
      <p className="muted small">These drive every stage. Change them and re-search to rebuild the tree.</p>

      <ProjectFields
        topic={topic}
        onTopic={setTopic}
        model={model}
        onModel={setModel}
        params={params}
        onParams={setParams}
        disabled={busy || saving}
      />

      {error && <p className="error">{error}</p>}

      <div className="row" style={{ marginTop: 18 }}>
        <button disabled={locked || !dirty} onClick={save}>
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button className="primary" disabled={locked} onClick={research}>
          {dirty ? 'Save & re-search' : 'Re-search'}
        </button>
        {dirty && <span className="chip amber">unsaved — a re-search saves first</span>}
      </div>
    </>
  )
}

/* ----------------------------------------------------------------- workbench */

function Step({ n, title, sub, children }: { n: number; title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="panel" style={{ marginTop: 14, animation: 'fadeUp .5s var(--ease) both' }}>
      <div className="section-title">
        <span className="num">{n}</span>
        <h3 style={{ margin: 0 }}>{title}</h3>
      </div>
      {sub && <p className="muted small">{sub}</p>}
      {children}
    </div>
  )
}

function Workbench({
  projectId,
  demo,
  nodes,
  runner,
  busy,
}: {
  projectId: string
  demo: boolean
  nodes: TreeNode[]
  runner: Runner
  busy: boolean
}) {
  // an implementation is on the table once compare has looked at it and kept it
  const survivors = nodes.filter(
    (n) =>
      n.stage === 'IMPL' &&
      n.status !== 'eliminated' &&
      nodes.some((c) => c.parentId === n.id && c.stage === 'COMPARE'),
  )

  const [picked, setPicked] = useState<string>('')
  const impl = survivors.find((n) => n.id === picked)
  const educate = impl ? nodes.find((n) => n.parentId === impl.id && n.stage === 'EDUCATE') : undefined
  const build = educate ? nodes.find((n) => n.parentId === educate.id && n.stage === 'BUILD') : undefined
  const [passed, setPassed] = useState(false)
  const unlocked = passed || demo

  return (
    <section>
      <div className="section-title">
        <span className="num">02</span>
        <h2>Workbench</h2>
      </div>
      <p className="muted">What survived the pipeline. Pick one, learn the research behind it, then build it.</p>

      {survivors.length === 0 ? (
        <div className="empty">
          <p style={{ margin: 0 }}>Nothing has made it through compare yet.</p>
        </div>
      ) : (
        <div className="split">
          <div className="tree sticky">
            <h4 style={{ margin: '4px 8px 10px' }}>Surviving implementations</h4>
            <ul>
              {survivors.map((s) => (
                <li key={s.id}>
                  <button className="node" aria-current={s.id === impl?.id} onClick={() => setPicked(s.id)}>
                    <span className="badge stage" data-stage="IMPL">
                      IMPL
                    </span>
                    <span className="title">{s.title}</span>
                    {nodes.some((n) => n.parentId === s.id && n.stage === 'EDUCATE') && (
                      <span className="badge green">educated</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            {!impl ? (
              <div className="panel empty" style={{ borderStyle: 'dashed' }}>
                <p style={{ margin: 0 }}>Select an implementation.</p>
              </div>
            ) : (
              <div key={impl.id} className="detail">
                <div className="panel">
                  <div className="spread">
                    <h2 className="serif" style={{ fontSize: 30, margin: 0 }}>
                      {impl.title}
                    </h2>
                    <div className="row">
                      <button
                        className={educate ? '' : 'primary'}
                        disabled={busy}
                        onClick={() => runner.start(`/api/nodes/${impl.id}/run`, { action: 'EDUCATE' })}
                      >
                        {educate ? 'Re-educate' : 'Educate'}
                      </button>
                      <button
                        className={educate && unlocked ? 'primary' : ''}
                        disabled={busy || !educate || !unlocked}
                        onClick={() => educate && runner.start(`/api/nodes/${educate.id}/run`, { action: 'BUILD' })}
                        title={!educate ? 'Educate first' : !unlocked ? 'Pass the defense first' : undefined}
                      >
                        {build ? 'Re-build' : 'Build'}
                      </button>
                    </div>
                  </div>
                  {educate && !unlocked && (
                    <p className="chip amber" style={{ marginTop: 12 }}>
                      Build unlocks once you pass the defense.
                    </p>
                  )}
                  {educate && demo && !passed && (
                    <p className="faint small" style={{ marginTop: 12, marginBottom: 0 }}>
                      Demo: try the defense below, but you can build without passing it.
                    </p>
                  )}
                  <Log events={runner.events} running={runner.running} />
                </div>

                {educate ? (
                  <>
                    <Step n={1} title="Learn" sub="The research behind this product, in plain language.">
                      <Detail node={educate} />
                    </Step>
                    <Step n={2} title={demo ? 'Research guide' : 'Discuss'} sub={demo ? 'A limited offline guide to the saved evidence, terms, gaps and reading plan. No live model call.' : 'Ask the tutor anything about this finding.'}>
                      <Chat nodeId={educate.id} demo={demo} />
                    </Step>
                    <Step n={3} title="Defend" sub="Answer timed questions to show you understand what you are building.">
                      <Defense key={educate.id} nodeId={educate.id} onPassed={setPassed} disabled={busy} optional={demo} />
                    </Step>
                  </>
                ) : (
                  <Step n={1} title="Learn">
                    <p className="muted" style={{ margin: 0 }}>
                      Run Educate to get the plain-language summary and a research plan.
                    </p>
                  </Step>
                )}

                {build && educate && (
                  <Step n={4} title="Build" sub="Your prototype, pitch deck and report.">
                    <Detail node={build} />
                    <Files projectId={projectId} nodeId={educate.id} deckPath={deckPath(build)} />
                  </Step>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------- details */

function Chat({ nodeId, demo }: { nodeId: string; demo: boolean }) {
  const [messages, setMessages] = useState<{ id: string; role: string; content: string }[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetch(`/api/nodes/${nodeId}/chat`)
      .then((r) => r.json())
      .then((j) => setMessages(j.messages ?? []))
  }, [nodeId])

  useEffect(() => {
    const box = end.current?.parentElement
    box?.scrollTo({ top: box.scrollHeight, behavior: 'smooth' })
  }, [messages, busy])

  async function send(e: React.FormEvent) {
    e.preventDefault()
    const mine = text.trim()
    if (!mine) return
    setText('')
    setBusy(true)
    setMessages((m) => [...m, { id: `local-${Date.now()}`, role: 'user', content: mine }])
    const res = await fetch(`/api/nodes/${nodeId}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: mine }),
    })
    const json = await res.json()
    setMessages((m) => [
      ...m,
      { id: `reply-${Date.now()}`, role: 'assistant', content: json.reply ?? `error: ${json.error}` },
    ])
    setBusy(false)
  }

  return (
    <div className="chat">
      {(messages.length > 0 || busy) && (
        <div className="bubbles" style={{ maxHeight: 420, overflow: 'auto', paddingRight: 4 }}>
          {messages.map((m, i) => (
            <div key={m.id + i} className={`msg ${m.role}`}>
              <div className="who">{m.role === 'user' ? 'you' : demo ? 'guide' : 'tutor'}</div>
              <pre>{m.content}</pre>
            </div>
          ))}
          {busy && (
            <div className="msg assistant">
              <span className="typing-dots">
                <i />
                <i />
                <i />
              </span>
            </div>
          )}
          <div ref={end} />
        </div>
      )}
      <form onSubmit={send} className="composer">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={demo ? 'Ask for evidence, terms, gaps or a reading plan…' : 'Ask about this finding…'}
          disabled={busy}
        />
        <button className="primary" disabled={busy || !text.trim()}>
          {busy ? 'Thinking…' : 'Send'}
        </button>
      </form>
    </div>
  )
}

/** The deck the build stage reported, if it reported one. */
function deckPath(build: TreeNode): string | null {
  try {
    const { deckPath } = JSON.parse(build.data ?? '{}') as { deckPath?: string }
    return deckPath?.trim() || null
  } catch {
    return null
  }
}

function Files({
  projectId,
  nodeId,
  deckPath,
}: {
  projectId: string
  nodeId: string
  deckPath: string | null
}) {
  const [files, setFiles] = useState<string[]>([])
  const [open, setOpen] = useState<{ path: string; content: string } | null>(null)

  const base = `/api/projects/${projectId}/files?node=${encodeURIComponent(nodeId)}`
  // the static demo has no server to stream files, so it links to them directly
  const fileUrl = (p: string, mode: 'raw' | 'download') =>
    STATIC_DEMO ? (fileHref(projectId, nodeId, p) ?? '#') : `${base}&path=${encodeURIComponent(p)}&${mode}=1`
  const fileName = (p: string) => (STATIC_DEMO ? p.split('/').pop() : undefined)

  const load = useCallback(() => {
    fetch(base)
      .then((r) => r.json())
      .then((j) => setFiles(j.files ?? []))
  }, [base])

  useEffect(load, [load])

  return (
    <div>
      <h4>Files</h4>
      <div className="row">
        {deckPath && files.includes(deckPath) && (
          <a href={fileUrl(deckPath, 'raw')} target="_blank" rel="noreferrer" className="btn primary">
            Open pitch deck ↗
          </a>
        )}
        {files.length > 0 && STATIC_DEMO ? (
          <button type="button" onClick={() => void downloadZip(projectId, nodeId)}>
            Download all ({files.length}) as .zip
          </button>
        ) : files.length > 0 ? (
          <a href={`${base}&zip=1`} className="btn">
            Download all ({files.length}) as .zip
          </a>
        ) : (
          <button type="button" disabled>
            Download all (0) as .zip
          </button>
        )}
        <button type="button" className="ghost" onClick={load}>
          ↻ Refresh
        </button>
      </div>

      {files.length === 0 ? (
        <p className="muted">No files yet.</p>
      ) : (
        <div className="files">
          {files.map((f, i) => {
            const ext = f.split('.').pop()?.toLowerCase() ?? ''
            return (
              <div key={f} className={`file ${open?.path === f ? 'on' : ''}`} style={{ animationDelay: `${i * 0.05}s` }}>
                <div className="spread">
                  <span className={`ext ${ext === 'md' ? 'md' : ''}`}>{ext.slice(0, 4) || 'file'}</span>
                  {f === deckPath && <span className="badge amber">deck</span>}
                </div>
                <span className="name">{f}</span>
                <span className="acts">
                  <button
                    className="sm ghost"
                    style={{ padding: 0, minHeight: 0, color: 'var(--amber)' }}
                    onClick={() =>
                      fetch(`${base}&path=${encodeURIComponent(f)}`)
                        .then((r) => r.json())
                        .then(setOpen)
                    }
                  >
                    preview
                  </button>
                  <a href={fileUrl(f, 'raw')} target="_blank" rel="noreferrer" className="muted">
                    open
                  </a>
                  <a href={fileUrl(f, 'download')} download={fileName(f)} className="muted">
                    download
                  </a>
                </span>
              </div>
            )
          })}
        </div>
      )}

      {open && (
        <div key={open.path} className="preview">
          <div className="bar">
            <span>{open.path}</span>
            <button className="ghost sm" onClick={() => setOpen(null)}>
              ✕
            </button>
          </div>
          <pre>{open.content}</pre>
        </div>
      )}
    </div>
  )
}

/* --------------------------------------------------------------------- share */

function Share({
  projectId,
  token,
  onToken,
}: {
  projectId: string
  token: string | null
  onToken: (t: string | null) => void
}) {
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => '',
  )
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)

  const link = token ? `${origin}${shareHref(token)}` : ''

  async function toggle(on: boolean) {
    setBusy(true)
    const res = await fetch(`/api/projects/${projectId}/share`, { method: on ? 'POST' : 'DELETE' })
    const json = await res.json()
    setBusy(false)
    if (res.ok) onToken(on ? json.token : null)
  }

  async function copy() {
    await navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="row" style={{ marginBottom: 30 }}>
      {token ? (
        <>
          <span className="badge teal">
            <span className="dot done" style={{ background: 'var(--teal)' }} /> shared
          </span>
          <span className="share-link">
            <input readOnly value={link} onFocus={(e) => e.target.select()} />
            <button className="sm primary" onClick={copy}>
              {copied ? 'Copied ✓' : 'Copy link'}
            </button>
          </span>
          <a href={link} target="_blank" rel="noreferrer" className="btn sm ghost">
            open ↗
          </a>
          <button className="sm ghost" onClick={() => toggle(false)} disabled={busy}>
            Stop sharing
          </button>
        </>
      ) : (
        <>
          <button className="sm" onClick={() => toggle(true)} disabled={busy}>
            ⤴ Share tree
          </button>
          <span className="faint small">Anyone with the link can view the tree and comment on its items.</span>
        </>
      )}
    </div>
  )
}

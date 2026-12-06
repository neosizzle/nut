'use client'

import { useId, useState } from 'react'
import { SYNTHETIC_PAPER_TITLE } from '@/lib/sample-topics'

export type TreeNode = {
  id: string
  parentId: string | null
  stage: string
  title: string
  status: string
  data: string | null
  hasSession: boolean
}

export function ResearchTree({
  nodes,
  selected,
  onSelect,
  counts,
}: {
  nodes: TreeNode[]
  selected: string
  onSelect: (id: string) => void
  counts?: Record<string, number>
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const parentIds = new Set(nodes.flatMap((n) => n.parentId ? [n.parentId] : []))
  const anyCollapsed = [...parentIds].some((id) => collapsed.has(id))
  const anyExpanded = [...parentIds].some((id) => !collapsed.has(id))

  function toggle(id: string) {
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div className="tree sticky">
      {parentIds.size > 0 && (
        <div className="tree-controls">
          <button type="button" className="ghost sm" disabled={!anyExpanded} onClick={() => setCollapsed(parentIds)}>
            Collapse all
          </button>
          <button type="button" className="ghost sm" disabled={!anyCollapsed} onClick={() => setCollapsed(new Set())}>
            Expand all
          </button>
        </div>
      )}
      <ul>
        {nodes.filter((n) => !n.parentId).map((node) => (
          <Branch key={node.id} node={node} nodes={nodes} selected={selected} onSelect={onSelect} counts={counts} collapsed={collapsed} onToggle={toggle} />
        ))}
      </ul>
    </div>
  )
}

function Branch({
  node,
  nodes,
  selected,
  onSelect,
  counts,
  collapsed,
  onToggle,
}: {
  node: TreeNode
  nodes: TreeNode[]
  selected: string
  onSelect: (id: string) => void
  counts?: Record<string, number>
  collapsed: Set<string>
  onToggle: (id: string) => void
}) {
  const childrenId = useId()
  const children = nodes.filter((n) => n.parentId === node.id)
  const expanded = !collapsed.has(node.id)
  const gone = node.status === 'eliminated'
  const comments = counts?.[node.id] ?? 0
  return (
    <li>
      <div className="branch-row">
        {children.length > 0 ? (
          <button type="button" className="branch-toggle" aria-label={`${expanded ? 'Collapse' : 'Expand'} ${node.title}`} aria-expanded={expanded} aria-controls={childrenId} onClick={() => onToggle(node.id)}>
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true">
              <path d="m6 3 5 5-5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        ) : <span className="branch-spacer" aria-hidden="true" />}
        <button type="button" className={`node ${gone ? 'gone' : ''}`} aria-current={node.id === selected} onClick={() => onSelect(node.id)}>
          <span className="badge stage" data-stage={node.stage}>
            {node.stage}
          </span>
          <span className="title">
            {node.title}
            {(node.status !== 'done' || comments > 0) && (
              <span className="meta">
                {node.status === 'running' && (
                  <>
                    <span className="dot running" /> running
                  </>
                )}
                {node.status === 'pending' && (
                  <>
                    <span className="dot" /> queued
                  </>
                )}
                {node.status === 'error' && (
                  <span className="error">
                    <span className="dot error" /> error
                  </span>
                )}
                {gone && <span className="error">eliminated</span>}
                {comments > 0 && (
                  <span className="chip amber" style={{ padding: '2px 7px' }}>
                    {comments} comment{comments === 1 ? '' : 's'}
                  </span>
                )}
              </span>
            )}
          </span>
        </button>
      </div>
      {children.length > 0 && (
        <ul id={childrenId} hidden={!expanded}>
          {children.map((c) => (
            <Branch key={c.id} node={c} nodes={nodes} selected={selected} onSelect={onSelect} counts={counts} collapsed={collapsed} onToggle={onToggle} />
          ))}
        </ul>
      )}
    </li>
  )
}

/* -------------------------------------------------------------- detail */

type Source = { title: string; url: string; note: string } | null

type IdeaPayload = {
  summary?: string
  mechanism?: string
  whatIsNew?: string
  evidence?: { design?: string; population?: string; result?: string; limitations?: string }
  maturity?: string
  paper?: { title?: string; authors?: string; year?: number; venue?: string; citations?: number; url?: string; language?: string }
}

type BreakPayload = {
  support?: { claim: string; evidence: string; source: Source }[]
  gaps?: { kind: string; detail: string; severity: string; closable: boolean }[]
  transfer?: string
  verdict?: string
  reason?: string
}

type ImplPayload = {
  pitch?: string
  targetUser?: string
  form?: string
  hardware?: string
  coreLoop?: string
  marketData?: { claim: string; number: string; source: Source }[]
}

type ComparePayload = {
  competitors?: { name: string; url: string; readiness: string; markets: string; presentInTargetLocale: boolean; notes: string }[]
  localizationOpportunity?: string
  featureSuggestions?: string[]
  verdict?: string
  reason?: string
}

type EducatePayload = {
  laymanSummary: string
  researchPlan: { step: number; action: string; resource: string; minutes: number }[]
  keyTerms: { term: string; plainMeaning: string }[]
  openQuestions: string[]
}

type BuildPayload = { summary?: string; files?: { path: string; purpose: string }[]; deckPath?: string; runInstructions?: string }

const isUrl = (s?: string) => !!s && /^https?:\/\//i.test(s)

function Ext({ href, children }: { href?: string; children: React.ReactNode }) {
  if (!isUrl(href)) return <>{children}</>
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}

function Cite({ source }: { source: Source }) {
  if (!source) return <span className="faint small">no source</span>
  return (
    <span className="small">
      <Ext href={source.url}>{source.title || source.url}</Ext>
      {source.note && <span className="faint"> — {source.note}</span>}
    </span>
  )
}

function Verdict({ verdict, reason }: { verdict?: string; reason?: string }) {
  if (!verdict) return null
  const keep = verdict === 'keep'
  return (
    <div className={`callout ${keep ? 'teal' : 'red'}`}>
      <span className={`badge ${keep ? 'green' : 'red'}`}>{keep ? 'keep' : 'eliminate'}</span>{' '}
      <span>{reason}</span>
    </div>
  )
}

const SEVERITY: Record<string, string> = { low: 'teal', medium: 'amber', high: 'red' }
const READINESS: Record<string, string> = {
  'research-only': '',
  prototype: 'violet',
  beta: 'amber',
  shipping: 'red',
  mature: 'red',
}

function Kv({ items }: { items: [string, React.ReactNode][] }) {
  const shown = items.filter(([, v]) => v !== undefined && v !== null && v !== '')
  if (!shown.length) return null
  return (
    <div className="kv">
      {shown.map(([k, v]) => (
        <div key={k}>
          <div className="k">{k}</div>
          <div className="v">{v}</div>
        </div>
      ))}
    </div>
  )
}

export function Detail({ node }: { node: TreeNode }) {
  if (!node.data) return node.stage === 'ROOT' ? null : <p className="muted">Nothing here yet.</p>
  let parsed: unknown
  try {
    parsed = JSON.parse(node.data)
  } catch {
    return <pre className="json">{node.data}</pre>
  }

  if (node.stage === 'ROOT') {
    const { searchNotes } = parsed as { searchNotes?: string }
    if (!searchNotes) return null
    return (
      <div className="detail">
        <h4>Search notes</h4>
        <p className="muted">{searchNotes}</p>
      </div>
    )
  }

  if (node.stage === 'IDEA') {
    const d = parsed as IdeaPayload
    const synthetic = d.paper?.title === SYNTHETIC_PAPER_TITLE && !d.paper.url
    return (
      <div className="detail">
        {d.summary && <p className="lead">{d.summary}</p>}
        {d.mechanism && (
          <div className="callout">
            <h4 style={{ marginTop: 0 }}>Mechanism</h4>
            {d.mechanism}
          </div>
        )}
        {d.whatIsNew && (
          <>
            <h4>What is new</h4>
            <p>{d.whatIsNew}</p>
          </>
        )}
        {d.evidence && (
          <>
            <h4>Evidence</h4>
            <Kv
              items={[
                ['Design', d.evidence.design],
                ['Population', d.evidence.population],
                ['Result', d.evidence.result],
                ['Maturity', (synthetic || d.maturity) && <span className="badge amber">{synthetic ? 'Synthetic — no study' : d.maturity}</span>],
              ]}
            />
            {d.evidence.limitations && <p className="muted small">Limitations: {d.evidence.limitations}</p>}
          </>
        )}
        {d.paper && (
          <>
            <h4>{synthetic ? 'Synthetic example' : 'Paper'}</h4>
            <div className="list-cards">
              <div style={{ padding: '12px 14px', borderRadius: 12, background: 'rgba(0,0,0,.2)', border: '1px solid var(--border)' }}>
                <strong>
                  <Ext href={d.paper.url}>{d.paper.title}</Ext>
                </strong>
                <div className="muted small">
                  {[d.paper.authors, d.paper.venue, d.paper.year].filter(Boolean).join(' · ')}
                </div>
                <div className="row" style={{ marginTop: 8 }}>
                  {d.paper.citations !== undefined && <span className="chip">{synthetic ? 'No study or citations' : d.paper.citations === 0 ? 'citation count unverified' : `≈ ${d.paper.citations} citations at collection`}</span>}
                  {d.paper.language && <span className="chip">{d.paper.language}</span>}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    )
  }

  if (node.stage === 'BREAK') {
    const d = parsed as BreakPayload
    return (
      <div className="detail">
        <Verdict verdict={d.verdict} reason={d.reason} />
        {!!d.support?.length && (
          <>
            <h4>Support</h4>
            <ul className="list-cards">
              {d.support.map((s, i) => (
                <li key={i}>
                  <strong>{s.claim}</strong>
                  <div className="muted small">{s.evidence}</div>
                  <Cite source={s.source} />
                </li>
              ))}
            </ul>
          </>
        )}
        {!!d.gaps?.length && (
          <>
            <h4>Gaps ({d.gaps.length})</h4>
            <ul className="list-cards">
              {d.gaps.map((g, i) => (
                <li key={i}>
                  <div className="row" style={{ marginBottom: 6 }}>
                    <span className={`badge ${SEVERITY[g.severity] ?? ''}`}>{g.severity}</span>
                    <span className="chip">{g.kind}</span>
                    {g.closable && <span className="chip green">closable</span>}
                  </div>
                  {g.detail}
                </li>
              ))}
            </ul>
          </>
        )}
        {d.transfer && (
          <>
            <h4>Transfer</h4>
            <p>{d.transfer}</p>
          </>
        )}
      </div>
    )
  }

  if (node.stage === 'IMPL') {
    const d = parsed as ImplPayload
    return (
      <div className="detail">
        {d.pitch && <p className="lead">{d.pitch}</p>}
        <Kv
          items={[
            ['Target user', d.targetUser],
            ['Form', d.form],
            ['Hardware', d.hardware],
          ]}
        />
        {d.coreLoop && (
          <div className="callout teal">
            <h4 style={{ marginTop: 0 }}>Core loop</h4>
            {d.coreLoop}
          </div>
        )}
        {!!d.marketData?.length && (
          <>
            <h4>Market data</h4>
            <ul className="list-cards market-data">
              {d.marketData.map((m, i) => (
                <li key={i}>
                  <div className="market-metric grad">{m.number}</div>
                  <div className="market-claim">{m.claim}</div>
                  <Cite source={m.source} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    )
  }

  if (node.stage === 'COMPARE') {
    const d = parsed as ComparePayload
    return (
      <div className="detail">
        <Verdict verdict={d.verdict} reason={d.reason} />
        {!!d.competitors?.length && (
          <>
            <h4>Competitors ({d.competitors.length})</h4>
            <ul className="list-cards">
              {d.competitors.map((c, i) => (
                <li key={i}>
                  <div className="spread">
                    <strong>
                      <Ext href={c.url}>{c.name}</Ext>
                    </strong>
                    <span className="row" style={{ gap: 6 }}>
                      <span className={`badge ${READINESS[c.readiness] ?? ''}`}>{c.readiness}</span>
                      <span className={`badge ${c.presentInTargetLocale ? 'red' : 'green'}`}>
                        {c.presentInTargetLocale ? 'in target locale' : 'locale not confirmed'}
                      </span>
                    </span>
                  </div>
                  <div className="muted small">{c.markets}</div>
                  {c.notes && <div className="small" style={{ marginTop: 4 }}>{c.notes}</div>}
                </li>
              ))}
            </ul>
          </>
        )}
        {d.localizationOpportunity && (
          <div className="callout" style={{ marginTop: 14 }}>
            <h4 style={{ marginTop: 0 }}>Localization opportunity</h4>
            {d.localizationOpportunity}
          </div>
        )}
        {!!d.featureSuggestions?.length && (
          <>
            <h4>What everyone is missing</h4>
            <ul className="list-cards">
              {d.featureSuggestions.map((f, i) => (
                <li key={i}>✦ {f}</li>
              ))}
            </ul>
          </>
        )}
      </div>
    )
  }

  if (node.stage === 'EDUCATE') {
    const e = parsed as EducatePayload
    const total = e.researchPlan?.reduce((s, x) => s + (x.minutes || 0), 0) ?? 0
    return (
      <div className="detail">
        <h4 style={{ marginTop: 0 }}>In plain words</h4>
        <p className="lead">{e.laymanSummary}</p>
        <h4>
          Research plan {total > 0 && <span className="faint">· about {total} min</span>}
        </h4>
        <ol className="steps">
          {e.researchPlan?.map((s) => (
            <li key={s.step}>
              <span>
                {s.action}
                <br />
                <span className="small">
                  {isUrl(s.resource) ? (
                    <a href={s.resource} target="_blank" rel="noreferrer">
                      {s.resource}
                    </a>
                  ) : (
                    <span className="faint">{s.resource}</span>
                  )}
                </span>
              </span>
              <span className="chip">{s.minutes} min</span>
            </li>
          ))}
        </ol>
        <h4>Key terms</h4>
        <div className="kv">
          {e.keyTerms?.map((t) => (
            <div key={t.term}>
              <div className="v" style={{ fontWeight: 600 }}>
                {t.term}
              </div>
              <div className="muted small">{t.plainMeaning}</div>
            </div>
          ))}
        </div>
        <h4>Open questions</h4>
        <ul className="list-cards open-questions">
          {e.openQuestions?.map((q) => (
            <li key={q}>
              <svg className="question-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4M12 16.5h.01" />
              </svg>
              <span>{q}</span>
            </li>
          ))}
        </ul>
      </div>
    )
  }

  if (node.stage === 'BUILD') {
    const d = parsed as BuildPayload
    return (
      <div className="detail">
        {d.summary && <p className="lead">{d.summary}</p>}
        {d.runInstructions && (
          <>
            <h4>Run it</h4>
            <pre className="json">{d.runInstructions}</pre>
          </>
        )}
      </div>
    )
  }

  return <pre className="json">{JSON.stringify(parsed, null, 2)}</pre>
}

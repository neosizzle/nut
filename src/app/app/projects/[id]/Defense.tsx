'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { DefenseView } from '@/lib/pipeline/defense-core'

/**
 * The gate between educate and build. Questions arrive one at a time, each on
 * its own clock; when it runs out, whatever is written is submitted.
 */
export default function Defense({
  nodeId,
  onPassed,
  disabled,
  optional,
}: {
  nodeId: string
  onPassed: (passed: boolean) => void
  disabled: boolean
  optional?: boolean
}) {
  const [attempts, setAttempts] = useState<DefenseView[]>([])
  const [shown, setShown] = useState<DefenseView | null>(null)
  const [phase, setPhase] = useState<'idle' | 'generating' | 'answering' | 'submitting'>('idle')
  const [error, setError] = useState('')
  const [draft, setDraft] = useState('')
  const [left, setLeft] = useState(0)
  const [deadline, setDeadline] = useState(0)
  const draftRef = useRef('')

  const write = (text: string) => {
    draftRef.current = text
    setDraft(text)
  }

  // the clock is the server's: pin the deadline once, when the question arrives
  const show = useCallback((d: DefenseView | null) => {
    setShown(d)
    if (d?.current) setDeadline(Date.now() + d.current.remaining * 1000)
  }, [])

  const fetchAttempts = useCallback(
    (): Promise<DefenseView[]> =>
      fetch(`/api/nodes/${nodeId}/defense`)
        .then((r) => r.json())
        .then((j) => j.defenses ?? []),
    [nodeId],
  )

  const apply = useCallback(
    (list: DefenseView[]) => {
      setAttempts(list)
      onPassed(list.some((d) => d.status === 'passed'))
    },
    [onPassed],
  )

  const load = useCallback(() => fetchAttempts().then(apply), [fetchAttempts, apply])

  // pick up an attempt left open by a reload — its clock kept running
  useEffect(() => {
    fetchAttempts().then((list) => {
      apply(list)
      const open = list.find((d) => d.status === 'active')
      if (open) {
        show(open)
        setPhase('answering')
      }
    })
  }, [fetchAttempts, apply, show])

  async function start() {
    setPhase('generating')
    setError('')
    write('')
    show(null)
    const res = await fetch(`/api/nodes/${nodeId}/defense`, { method: 'POST' })
    const json = await res.json()
    if (!res.ok) {
      setError(json.error ?? 'could not start the defense')
      setPhase('idle')
      return
    }
    show(json.defense)
    setPhase('answering')
  }

  const submitting = useRef(false)
  const submit = useCallback(async () => {
    const q = shown?.current
    if (!shown || !q || submitting.current) return
    submitting.current = true
    setPhase('submitting')
    const res = await fetch(`/api/defenses/${shown.id}/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ index: q.index, text: draftRef.current }),
    })
    const json = await res.json()
    submitting.current = false
    write('')
    if (!res.ok) {
      setError(json.error ?? 'could not submit')
      show(null)
      setPhase('idle')
      await load()
      return
    }
    const next: DefenseView = json.defense
    show(next)
    if (next.status === 'active') {
      setPhase('answering')
    } else {
      setPhase('idle')
      await load()
    }
  }, [shown, load, show])

  const current = shown?.current
  useEffect(() => {
    if (!deadline || phase !== 'answering') return
    const tick = () => {
      const s = Math.ceil((deadline - Date.now()) / 1000)
      setLeft(Math.max(0, s))
      if (s <= 0) void submit()
    }
    tick()
    const t = setInterval(tick, 250)
    return () => clearInterval(t)
  }, [deadline, phase, submit])

  const passed = attempts.some((d) => d.status === 'passed')
  const answering = phase === 'answering' || phase === 'submitting'

  return (
    <div className={`defense ${passed ? 'passed' : ''}`}>
      <div className="row" style={{ marginBottom: 12 }}>
        {passed ? (
          <span className="badge green">passed — build unlocked</span>
        ) : (
          <span className="badge amber">{optional ? 'optional in a demo' : 'required before build'}</span>
        )}
      </div>

      {phase === 'generating' && (
        <div className="callout">
          <p className="muted small">Generating a fresh set of questions from the tree…</p>
          <div className="skeleton">
            <i />
            <i />
            <i />
          </div>
        </div>
      )}

      {answering && current && shown && (
        <div key={current.index} className="question callout" style={{ padding: 20 }}>
          <div className="spread">
            <div>
              <div className="pips" style={{ marginBottom: 8 }}>
                {Array.from({ length: shown.total }, (_, i) => (
                  <i key={i} className={i < current.index ? 'done' : i === current.index ? 'now' : ''} />
                ))}
              </div>
              <span className="muted small">
                Question {current.index + 1} of {shown.total} · {current.focus}
              </span>
            </div>
            <Timer left={left} total={current.seconds} />
          </div>
          <p className="q">{current.question}</p>
          <textarea
            value={draft}
            onChange={(e) => write(e.target.value)}
            rows={7}
            placeholder="Answer in your own words. When the timer runs out, what you have written is submitted."
            disabled={phase === 'submitting'}
            autoFocus
          />
          <div className="row" style={{ marginTop: 12 }}>
            <button className="primary" onClick={() => void submit()} disabled={phase === 'submitting'}>
              {phase === 'submitting'
                ? current.index + 1 === shown.total
                  ? 'Scoring your defense…'
                  : 'Submitting…'
                : current.index + 1 === shown.total
                  ? 'Submit & finish'
                  : 'Submit & next'}
            </button>
            <span className="faint small">You cannot go back to a question once it is submitted.</span>
          </div>
        </div>
      )}

      {!answering && phase !== 'generating' && (
        <>
          <p className="muted">
            Answer a series of timed questions about the research so far. They are regenerated on every attempt and scored
            against a rubric drawn from the tree and reviewers&apos; comments. The rubric is revealed after scoring.
          </p>
          <div className="row">
            <button className="primary" onClick={start} disabled={disabled}>
              {attempts.length ? 'Start a new defense' : 'Start defense'}
            </button>
          </div>
        </>
      )}

      {error && <p className="error">{error}</p>}

      {!answering && shown && shown.status !== 'active' && <Result key={shown.id} d={shown} />}

      {attempts.filter((d) => d.status !== 'active').length > 0 && (
        <>
          <h4>Attempts</h4>
          <div className="row">
            {attempts
              .filter((d) => d.status !== 'active')
              .map((d) => (
                <button
                  key={d.id}
                  className={`sm ${shown?.id === d.id ? '' : 'ghost'}`}
                  onClick={() => setShown(d)}
                  disabled={answering}
                >
                  <span className={`dot ${d.status === 'passed' ? 'done' : 'error'}`} />
                  {new Date(d.createdAt).toLocaleString()} — {d.status}
                  {d.score !== null && ` · ${d.score}%`}
                </button>
              ))}
          </div>
        </>
      )}
    </div>
  )
}

function Timer({ left, total }: { left: number; total: number }) {
  const r = 27
  const len = 2 * Math.PI * r
  const frac = total > 0 ? left / total : 0
  return (
    <div className={`timer ${left <= 15 ? 'low' : ''}`}>
      <svg width="64" height="64" viewBox="0 0 64 64">
        <circle className="track" cx="32" cy="32" r={r} />
        <circle className="bar" cx="32" cy="32" r={r} strokeDasharray={len} strokeDashoffset={len * (1 - frac)} />
      </svg>
      <span className="label">{clock(left)}</span>
    </div>
  )
}

function ScoreRing({ score, passed }: { score: number; passed: boolean }) {
  const r = 46
  const len = 2 * Math.PI * r
  return (
    <div className="ring">
      <svg width="108" height="108" viewBox="0 0 108 108">
        <circle className="track" cx="54" cy="54" r={r} />
        <circle
          className="bar"
          cx="54"
          cy="54"
          r={r}
          stroke={passed ? 'var(--green)' : 'var(--coral)'}
          strokeDasharray={len}
          strokeDashoffset={len * (1 - Math.max(0, Math.min(100, score)) / 100)}
          style={{ '--c': len } as React.CSSProperties}
        />
      </svg>
      <span className="label">
        <span>
          {score}
          <small>%</small>
        </span>
      </span>
    </div>
  )
}

function Result({ d }: { d: DefenseView }) {
  if (d.status === 'error' || !d.review) {
    return <p className="error">This attempt was not scored: {d.error ?? d.status}</p>
  }
  const passed = d.status === 'passed'
  return (
    <div className="detail" style={{ marginTop: 20 }}>
      <div className="score">
        <ScoreRing score={d.score ?? 0} passed={passed} />
        <div>
          <h3 style={{ fontSize: 20 }}>
            {d.score}% — {passed ? 'passed' : 'not passed'}
          </h3>
          <p className="faint small">pass mark {d.passMark}%</p>
          {d.summary && <p style={{ margin: 0 }}>{d.summary}</p>}
        </div>
      </div>
      <ol className="list-cards">
        {d.review.map((r, i) => (
          <li key={i}>
            <div className="spread" style={{ alignItems: 'flex-start' }}>
              <strong style={{ flex: 1 }}>{r.question}</strong>
              <span className="row" style={{ gap: 6 }}>
                {r.late && <span className="badge red">late</span>}
                <span className={`badge ${r.score >= 7 ? 'green' : r.score >= 4 ? 'amber' : 'red'}`}>{r.score}/10</span>
              </span>
            </div>
            <div className="faint small">{r.focus}</div>
            <div className="mini-bar">
              <i style={{ width: `${r.score * 10}%`, animationDelay: `${0.2 + i * 0.1}s` }} />
            </div>
            <p className="small" style={{ margin: '4px 0 8px' }}>
              {r.feedback}
            </p>
            <pre className="log" style={{ margin: '0 0 8px', maxHeight: 160 }}>
              {r.answer || '(no answer)'}
            </pre>
            <details>
              <summary>Rubric</summary>
              <ul style={{ listStyle: 'none', padding: 0, marginTop: 8 }}>
                {r.criteria.map((c) => (
                  <li key={c.point}>
                    <span className={`badge ${r.met.includes(c.point) ? 'green' : 'red'}`}>
                      {r.met.includes(c.point) ? 'met' : 'missed'}
                    </span>{' '}
                    {c.point} <span className="faint small">(weight {c.weight})</span>
                  </li>
                ))}
              </ul>
              <p className="muted small">Strong answer: {r.strongAnswer}</p>
            </details>
          </li>
        ))}
      </ol>
    </div>
  )
}

function clock(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

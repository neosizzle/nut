'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { defaultParams, Params } from '@/lib/params'
import ProjectFields from '@/components/ProjectFields'
import { SAMPLE_TOPICS } from '@/lib/sample-topics'
import { projectHref } from '@/lib/static-demo/paths'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export default function NewProject() {
  const router = useRouter()
  const [topic, setTopic] = useState('')
  const [model, setModel] = useState<string>('sonnet')
  const [params, setParams] = useState<Params>(defaultParams)
  const [busy, setBusy] = useState(false)
  const [typing, setTyping] = useState(false)
  const [error, setError] = useState('')

  async function create(body: { topic: string; model: string; params: Params; demo: boolean }) {
    setBusy(true)
    setError('')
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const json = await res.json()
    if (!res.ok) {
      setError(json.error ?? 'failed')
      setBusy(false)
      return
    }
    // the pipeline is already running — land on the project with its log attached
    router.push(projectHref(json.id, json.runId))
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    void create({ topic, model, params, demo: false })
  }

  /** Types a sample prompt into the form, then replays its cached research. */
  async function demo(pick?: number) {
    const sample = SAMPLE_TOPICS[pick ?? Math.floor(Math.random() * SAMPLE_TOPICS.length)]
    const demoParams = sample.params
    setTyping(true)
    setTopic('')
    for (let i = 1; i <= sample.topic.length; i++) {
      setTopic(sample.topic.slice(0, i))
      await sleep(28)
    }
    await sleep(250)
    setParams(demoParams)
    await sleep(700)
    setTyping(false)
    await create({ topic: sample.topic, model, params: demoParams, demo: true })
  }

  // the home page's "Try the demo" link lands here with ?demo=1
  const autoplayed = useRef(false)
  useEffect(() => {
    if (autoplayed.current || !new URLSearchParams(window.location.search).has('demo')) return
    autoplayed.current = true
    void demo()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on arrival
  }, [])

  const locked = busy || typing

  return (
    <main style={{ maxWidth: 880 }}>
      <Link href="/app" className="crumb">
        ← Projects
      </Link>
      <h1 className="serif" style={{ fontSize: 'clamp(36px, 5vw, 56px)', margin: '14px 0 8px' }}>
        What do you want to <em className="grad">build</em>?
      </h1>
      <p className="muted" style={{ fontSize: 16, marginBottom: 28 }}>
        Give NUT a topic. It searches the research worldwide, prunes what does not hold up, and grows the rest into
        products you can learn, defend and build.
      </p>

      <div className="card demo-card" style={{ marginBottom: 20 }}>
        <div className="demo-icon">▶</div>
        <div>
          <div className="spread">
            <strong>See it run end to end</strong>
            <button type="button" className="primary sm" onClick={() => demo()} disabled={locked}>
              {typing ? 'Typing a sample prompt…' : busy ? 'Starting…' : 'Demo: run a sample prompt'}
            </button>
          </div>
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            Fills in a sample topic and replays real, previously researched papers, market evidence and competitors.
            Education is cached too; the guide, defense and sample build run offline with no model calls or replay cost.
          </p>
          <div className="samples">
            {SAMPLE_TOPICS.map((s, i) => (
              <button key={s.label} type="button" className="ghost" onClick={() => demo(i)} disabled={locked}>
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <form onSubmit={submit} className="card">
        <ProjectFields
          topic={topic}
          onTopic={setTopic}
          model={model}
          onModel={setModel}
          params={params}
          onParams={setParams}
          disabled={locked}
          typing={typing}
        />

        {error && (
          <p className="error" style={{ marginTop: 14 }}>
            {error}
          </p>
        )}

        <div className="spread" style={{ marginTop: 22 }}>
          <span className="faint small">The pipeline starts as soon as you create the project.</span>
          <button type="submit" className="primary big" disabled={locked || !topic.trim()}>
            {busy ? 'Starting…' : 'Create & run pipeline'}
          </button>
        </div>
      </form>
    </main>
  )
}

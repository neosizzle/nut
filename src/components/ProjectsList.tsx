import Link from 'next/link'
import DeleteProject from '@/components/DeleteProject'
import Reveal from '@/components/Reveal'
import { projectHref } from '@/lib/static-demo/paths'

export type ProjectSummary = {
  id: string
  title: string
  topic: string
  model: string
  demo: boolean
  shared: boolean
  nodes: number
  createdAt: Date
}

/** The dashboard: every project, newest first. */
export default function ProjectsList({ projects, note }: { projects: ProjectSummary[]; note?: string }) {
  return (
    <main>
      <Reveal className="spread">
        <div>
          <span className="kicker">Your work</span>
          <h1 className="serif" style={{ fontSize: 44, margin: 0, fontWeight: 400 }}>
            Projects
          </h1>
          <p className="muted" style={{ margin: '6px 0 0' }}>
            {projects.length === 0
              ? 'Nothing here yet.'
              : `${projects.length} project${projects.length === 1 ? '' : 's'}`}
            {note && ` · ${note}`}
          </p>
        </div>
        <div className="row">
          <Link href="/app/new?demo=1" className="btn">
            Try the demo
          </Link>
          <Link href="/app/new" className="btn primary">
            + New project
          </Link>
        </div>
      </Reveal>
      <div style={{ height: 28 }} />
      {projects.length === 0 ? (
        <Reveal className="empty">
          <p style={{ fontSize: 17, color: 'var(--text)' }}>No projects yet.</p>
          <p>Start one from a topic, or let the demo build one for you.</p>
          <Link href="/app/new?demo=1" className="btn primary">
            Run the demo
          </Link>
        </Reveal>
      ) : (
        <div className="projects">
          {projects.map((p, i) => (
            <Reveal key={p.id} delay={Math.min(i, 6) * 0.06} className="card hover project-card">
              <Link href={projectHref(p.id)} className="cover" aria-label={p.title} />
              <div className="spread">
                <h3>
                  <Link href={projectHref(p.id)} className="over" style={{ color: 'var(--text)' }}>
                    {p.title}
                  </Link>
                </h3>
                <span className="row" style={{ gap: 6 }}>
                  {p.demo && <span className="badge amber">demo</span>}
                  {p.shared && <span className="badge teal">shared</span>}
                </span>
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                {p.topic}
              </p>
              <div className="foot">
                <span className="row" style={{ gap: 12 }}>
                  <span>{p.model}</span>
                  <span>{p.nodes} nodes</span>
                  <span>{p.createdAt.toLocaleDateString()}</span>
                </span>
                <span className="over">
                  <DeleteProject id={p.id} title={p.title} home />
                </span>
              </div>
            </Reveal>
          ))}
        </div>
      )}
    </main>
  )
}

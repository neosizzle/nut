import type { DemoCacheInfo } from '@/lib/pipeline/demo-cache-format'

/** What a reviewer sees above a shared tree. */
export default function ShareHeader({
  project,
  cacheInfo,
}: {
  project: { title: string; topic: string; demo: boolean }
  cacheInfo: DemoCacheInfo | null
}) {
  return (
    <>
      <div className="row" style={{ gap: 8 }}>
        <span className="badge teal">shared · view only</span>
        {project.demo && (
          <span className="badge amber">
            {cacheInfo ? `demo · cached research ${cacheInfo.capturedAt.slice(0, 10)}` : 'demo · synthetic fixtures'}
          </span>
        )}
      </div>
      <div className="project-head">
        <div>
          <h1>{project.title}</h1>
          <p className="muted" style={{ maxWidth: 720 }}>
            The research tree for <strong style={{ color: 'var(--text)' }}>{project.topic}</strong>. Pick any item to
            read it and leave a comment. Comments are shown to the student and feed into the rubric for their defense.
          </p>
        </div>
      </div>
      <div style={{ height: 18 }} />
    </>
  )
}

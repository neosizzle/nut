import Link from 'next/link'
import DeleteProject from '@/components/DeleteProject'
import type { DemoCacheInfo } from '@/lib/pipeline/demo-cache-format'

/** Title, topic and badges above a project's tree. */
export default function ProjectHeader({
  project,
  cacheInfo,
}: {
  project: { id: string; title: string; topic: string; model: string; demo: boolean }
  cacheInfo: DemoCacheInfo | null
}) {
  return (
    <>
      <Link href="/app" className="crumb">
        ← Projects
      </Link>
      <div className="project-head">
        <div style={{ minWidth: 0, flex: 1 }}>
          <h1>{project.title}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {project.topic}
          </p>
          <div className="row" style={{ marginTop: 12 }}>
            <span className="chip">{cacheInfo?.model ?? project.model}</span>
            {project.demo && (
              <span className="badge amber">
                {cacheInfo ? `demo · cached research ${cacheInfo.capturedAt.slice(0, 10)}` : 'demo · synthetic fixtures'}
              </span>
            )}
            {cacheInfo && <span className="faint small">Offline replay · no new model calls</span>}
          </div>
        </div>
        <DeleteProject id={project.id} title={project.title} />
      </div>
    </>
  )
}

import { Suspense } from 'react'
import { MEMORY } from '@/lib/static-demo/paths'
import { readSnapshot } from '@/lib/static-demo/read-snapshot'
import StaticProject from '@/components/static/StaticProject'

// only the snapshot's projects and the in-memory catch-all get a page
export const dynamicParams = false

export async function generateStaticParams() {
  const snapshot = await readSnapshot()
  return [...snapshot.projects.map((p) => ({ id: p.id })), { id: MEMORY }]
}

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <Suspense>
      <StaticProject id={id} />
    </Suspense>
  )
}

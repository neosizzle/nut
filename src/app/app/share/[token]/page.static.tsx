import { Suspense } from 'react'
import { MEMORY } from '@/lib/static-demo/paths'
import { readSnapshot } from '@/lib/static-demo/read-snapshot'
import StaticShare from '@/components/static/StaticShare'

// only the snapshot's share links and the in-memory catch-all get a page
export const dynamicParams = false

export async function generateStaticParams() {
  const snapshot = await readSnapshot()
  const tokens = snapshot.projects.flatMap((p) => (p.shareToken ? [p.shareToken] : []))
  return [...tokens.map((token) => ({ token })), { token: MEMORY }]
}

export default async function SharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  return (
    <Suspense>
      <StaticShare token={token} />
    </Suspense>
  )
}

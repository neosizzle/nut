import { notFound } from 'next/navigation'
import { sharedTree } from '@/lib/share'
import { demoCacheInfo } from '@/lib/pipeline/demo-cache'
import ShareHeader from './ShareHeader'
import ShareView from './ShareView'

export const dynamic = 'force-dynamic'

export default async function SharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const tree = await sharedTree(token)
  if (!tree) notFound()
  const cacheInfo = tree.project.demo ? await demoCacheInfo(tree.project.topic) : null

  return (
    <main>
      <ShareHeader project={tree.project} cacheInfo={cacheInfo} />
      <ShareView token={token} initialNodes={tree.nodes} initialComments={tree.comments} />
    </main>
  )
}

'use client'

import { useCallback, useEffect, useState } from 'react'
import { ResearchTree, Detail, TreeNode } from '@/components/Tree'
import Comments from '@/components/Comments'
import type { CommentView } from '@/lib/share'

export default function ShareView({
  token,
  initialNodes,
  initialComments,
}: {
  token: string
  initialNodes: TreeNode[]
  initialComments: CommentView[]
}) {
  const [nodes, setNodes] = useState(initialNodes)
  const [comments, setComments] = useState(initialComments)
  const [gone, setGone] = useState(false)
  const [selected, setSelected] = useState('')

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/share/${token}`)
    if (res.status === 404) return setGone(true)
    const json = await res.json()
    setNodes(json.nodes)
    setComments(json.comments)
  }, [token])

  // other viewers, and the pipeline itself, keep changing the tree
  useEffect(() => {
    const t = setInterval(refresh, 5000)
    return () => clearInterval(t)
  }, [refresh])

  async function post(nodeId: string, author: string, body: string) {
    const res = await fetch(`/api/share/${token}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodeId, author, body }),
    })
    const json = await res.json()
    if (!res.ok) return json.error ?? 'could not post'
    setComments((c) => [...c, json.comment])
    return null
  }

  if (gone)
    return (
      <div className="empty">
        <p style={{ margin: 0 }}>This link is no longer shared.</p>
      </div>
    )

  const node = nodes.find((n) => n.id === selected) ?? nodes.find((n) => !n.parentId)
  const counts: Record<string, number> = {}
  for (const c of comments) counts[c.nodeId] = (counts[c.nodeId] ?? 0) + 1

  return (
    <div className="split">
      <ResearchTree nodes={nodes} selected={node?.id ?? ''} onSelect={setSelected} counts={counts} />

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
                  <span className={`dot ${node.status === 'running' ? 'running' : node.status === 'done' ? 'done' : node.status === 'eliminated' || node.status === 'error' ? 'error' : ''}`} />
                  {node.status}
                </span>
              </div>
            </div>
            <Detail node={node} />
            <Comments
              key={node.id}
              comments={comments.filter((c) => c.nodeId === node.id)}
              onPost={(author, body) => post(node.id, author, body)}
            />
          </div>
        )}
      </div>
    </div>
  )
}

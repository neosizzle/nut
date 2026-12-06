'use client'

import { useState, useSyncExternalStore } from 'react'
import type { CommentView } from '@/lib/share'

const NAME_KEY = 'nut.commenter'

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('') || '?'

/** A node's comment thread. Pass `onPost` to let the viewer add to it. */
export default function Comments({
  comments,
  onPost,
}: {
  comments: CommentView[]
  onPost?: (author: string, body: string) => Promise<string | null>
}) {
  // the name a viewer last signed with, until they type a new one
  const remembered = useSyncExternalStore(
    () => () => {},
    () => localStorage.getItem(NAME_KEY) ?? '',
    () => '',
  )
  const [typed, setAuthor] = useState<string | null>(null)
  const author = typed ?? remembered
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!onPost) return
    setBusy(true)
    setError('')
    localStorage.setItem(NAME_KEY, author.trim())
    const err = await onPost(author.trim(), body.trim())
    setBusy(false)
    if (err) setError(err)
    else setBody('')
  }

  return (
    <div className="chat" style={{ marginTop: 24, paddingTop: 20, borderTop: '1px solid var(--border)' }}>
      <h3>
        Comments <span className="chip">{comments.length}</span>
      </h3>
      {comments.length === 0 && <p className="muted small">No comments on this item yet.</p>}
      {comments.map((c) => (
        <div key={c.id} className="comment">
          <span className="avatar">{initials(c.author)}</span>
          <div className="body">
            <strong>{c.author}</strong> <span className="faint small">· {new Date(c.createdAt).toLocaleString()}</span>
            <pre>{c.body}</pre>
          </div>
        </div>
      ))}

      {onPost && (
        <form onSubmit={submit} className="chat" style={{ marginTop: 6 }}>
          <input
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Your name"
            maxLength={60}
            disabled={busy}
            style={{ maxWidth: 280 }}
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Comment on this item — the student's defense will be tested on concerns raised here"
            maxLength={2000}
            rows={3}
            disabled={busy}
          />
          {error && <p className="error" style={{ margin: 0 }}>{error}</p>}
          <div className="row">
            <button className="primary" disabled={busy || !author.trim() || !body.trim()}>
              {busy ? 'Posting…' : 'Post comment'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

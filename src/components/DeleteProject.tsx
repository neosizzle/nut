'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function DeleteProject({ id, title, home }: { id: string; title: string; home?: boolean }) {
  const router = useRouter()
  const [deleting, setDeleting] = useState(false)

  async function remove() {
    if (!window.confirm(`Delete "${title}"? Its tree, comments, defenses and built files are removed for good.`)) return
    setDeleting(true)
    const res = await fetch(`/api/projects/${id}`, { method: 'DELETE' })
    if (!res.ok) {
      setDeleting(false)
      window.alert('Could not delete the project.')
      return
    }
    if (home) router.refresh()
    else router.push('/app')
  }

  return (
    <button onClick={remove} disabled={deleting} className="danger sm">
      {deleting ? 'Deleting…' : 'Delete'}
    </button>
  )
}

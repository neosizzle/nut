import Link from 'next/link'

export function Loading() {
  return (
    <main>
      <p className="muted">Loading…</p>
    </main>
  )
}

/** For an id that is not in memory: never existed, deleted, or lost on reload. */
export function Missing({ what }: { what: string }) {
  return (
    <main>
      <div className="empty">
        <p style={{ margin: 0 }}>
          This {what} is not here. The static demo keeps changes in memory, so anything created before the last reload
          is gone.
        </p>
        <p style={{ marginBottom: 0 }}>
          <Link href="/app" className="btn">
            ← Projects
          </Link>
        </p>
      </div>
    </main>
  )
}

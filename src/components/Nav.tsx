import Link from 'next/link'
import Logo from './Logo'

export default function Nav({ variant }: { variant: 'site' | 'app' }) {
  return (
    <nav className="nav">
      <div className="container">
        <Link href={variant === 'app' ? '/app' : '/'} className="brand">
          <Logo />
          NUT
          {variant === 'app' && <span className="badge amber">app</span>}
        </Link>
        <div className="nav-links">
          {variant === 'site' ? (
            <>
              <Link href="/#how">How it works</Link>
              <Link href="/#features">Features</Link>
              <Link href="/app/new?demo=1">Try the demo</Link>
              <Link href="/app" className="btn primary sm keep">
                Open the app →
              </Link>
            </>
          ) : (
            <>
              <Link href="/">Home</Link>
              <Link href="/app">Projects</Link>
              <Link href="/app/new?demo=1">Try the demo</Link>
              <Link href="/app/new" className="btn primary sm keep">
                New project
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  )
}

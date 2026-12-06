import type { NextConfig } from 'next'

// `npm run build:static` sets this: a server-less export where the browser
// answers /api/* from a database snapshot (see scripts/build-static.mjs).
const STATIC_DEMO = process.env.NEXT_PUBLIC_STATIC_DEMO === '1'

const nextConfig: NextConfig = {
  // Every page here reads live pipeline state from SQLite, so there is nothing
  // to cache — cacheComponents would only conflict with `dynamic = 'force-dynamic'`.
  cacheComponents: false,
  // better-sqlite3 is native; keep it external to the server bundle.
  serverExternalPackages: ['better-sqlite3', '@prisma/adapter-better-sqlite3'],
  experimental: {
    agentUpgrade: 'security',
  },
  ...(STATIC_DEMO
    ? {
        output: 'export',
        // a custom distDir is the export's destination, and keeps .next for the server build
        distDir: 'out',
        // every page is a folder with an index.html, which any static host serves
        trailingSlash: true,
        // only *.static.tsx files are routes: no API routes, and client-side pages
        // in place of the ones that read the database per request
        pageExtensions: ['static.tsx'],
      }
    : {
        // The app moved under /app; keep old project and share links working.
        async redirects() {
          return [
            { source: '/new', destination: '/app/new', permanent: true },
            { source: '/projects/:id', destination: '/app/projects/:id', permanent: true },
            { source: '/share/:token', destination: '/app/share/:token', permanent: true },
          ]
        },
      }),
}

export default nextConfig

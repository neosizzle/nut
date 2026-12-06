#!/usr/bin/env node
/**
 * npm run build:static — the app as a static site in out/, for hosts with no
 * server (e.g. dropping the folder on Vercel).
 *
 *   1. snapshots the database into .static-demo/snapshot.json
 *   2. builds with NEXT_PUBLIC_STATIC_DEMO=1: next.config.ts switches to
 *      `output: 'export'` and only *.static.tsx files are routes
 *   3. copies the snapshot, the demo research caches and workspaces/ into out/
 *
 * The site answers /api/* in the browser from that snapshot. Writes stay in
 * memory and are lost on reload. Everything in the database and in workspaces/
 * is published.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const out = path.join(root, 'out')
const bin = (name) => path.join(root, 'node_modules', '.bin', name)

function run(cmd, args, env = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', env: { ...process.env, ...env } })
  return r.status ?? 1
}

/**
 * An export always builds in .next (only its output goes to out/), which would
 * replace the server build. Park the server build while it runs. .next/dev
 * belongs to a running `next dev` and is left where it is.
 */
const next = path.join(root, '.next')
const parked = path.join(root, '.static-demo/next-server')
const entries = async (dir) => (await fs.readdir(dir).catch(() => [])).filter((e) => e !== 'dev')

async function park() {
  await fs.rm(parked, { recursive: true, force: true })
  await fs.mkdir(parked, { recursive: true })
  for (const e of await entries(next)) await fs.rename(path.join(next, e), path.join(parked, e))
}

async function unpark() {
  for (const e of await entries(next)) await fs.rm(path.join(next, e), { recursive: true, force: true })
  await fs.mkdir(next, { recursive: true })
  for (const e of await entries(parked)) await fs.rename(path.join(parked, e), path.join(next, e))
  await fs.rm(parked, { recursive: true, force: true })
}

if (run(bin('tsx'), ['scripts/static-snapshot.ts']) !== 0) process.exit(1)

await park()
let status
try {
  status = run(bin('next'), ['build'], { NEXT_PUBLIC_STATIC_DEMO: '1' })
} finally {
  await unpark()
}
if (status !== 0) process.exit(status)

const skip = new Set(['node_modules', '.git', '.next', '.DS_Store'])
await fs.mkdir(path.join(out, 'static-demo'), { recursive: true })
await fs.copyFile(path.join(root, '.static-demo/snapshot.json'), path.join(out, 'static-demo/snapshot.json'))
await fs.cp(path.join(root, 'src/lib/pipeline/demo-cache'), path.join(out, 'static-demo/cache'), { recursive: true })

// only the folders the snapshot indexes: projects that still exist
const snapshot = JSON.parse(await fs.readFile(path.join(root, '.static-demo/snapshot.json'), 'utf8'))
await fs.rm(path.join(out, 'workspaces'), { recursive: true, force: true })
for (const key of Object.keys(snapshot.files)) {
  await fs.cp(path.join(root, 'workspaces', key), path.join(out, 'workspaces', key), {
    recursive: true,
    filter: (src) => !skip.has(path.basename(src)),
  })
}

console.log('\nStatic site ready in out/')

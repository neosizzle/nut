/**
 * Writes .static-demo/snapshot.json for the static build: every row of the
 * database, plus an index of the workspace files. Run by build-static.mjs.
 */
import 'dotenv/config'
import fs from 'node:fs/promises'
import path from 'node:path'
import { prisma } from '../src/lib/db'
import { SAMPLE_TOPICS } from '../src/lib/sample-topics'
import { SNAPSHOT_FILE, type Snapshot } from '../src/lib/static-demo/snapshot'

const ROOT = process.cwd()
const WORKSPACES = path.join(ROOT, 'workspaces')
const CACHE_DIR = path.join(ROOT, 'src/lib/pipeline/demo-cache')
// the same folders the server's file browser skips
const SKIP = new Set(['node_modules', '.git', '.next'])

async function walk(dir: string, base: string, out: string[] = []) {
  let entries
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const e of entries) {
    if (SKIP.has(e.name) || e.name === '.DS_Store') continue
    const full = path.join(dir, e.name)
    if (e.isDirectory()) await walk(full, base, out)
    else if (e.isFile()) out.push(path.relative(base, full).split(path.sep).join('/'))
  }
  return out
}

const iso = (d: Date) => d.toISOString()

async function main() {
  const [projects, nodes, messages, comments, defenses] = await Promise.all([
    prisma.project.findMany({ orderBy: { createdAt: 'asc' } }),
    prisma.node.findMany({ orderBy: { createdAt: 'asc' } }),
    prisma.message.findMany({ orderBy: { createdAt: 'asc' } }),
    prisma.comment.findMany({ orderBy: { createdAt: 'asc' } }),
    prisma.defense.findMany({ orderBy: { createdAt: 'asc' } }),
  ])

  // every build folder of the projects that still exist, including ones a re-run
  // left behind; a deleted project's leftovers are not published
  const files: Snapshot['files'] = {}
  for (const p of projects) {
    for (const dir of await fs.readdir(path.join(WORKSPACES, p.id)).catch(() => [] as string[])) {
      const key = `${p.id}/${dir}`
      const list = (await walk(path.join(WORKSPACES, key), path.join(WORKSPACES, key))).sort()
      if (list.length) files[key] = list
    }
  }

  const caches: Snapshot['caches'] = {}
  for (const sample of SAMPLE_TOPICS) {
    try {
      const cache = JSON.parse(await fs.readFile(path.join(CACHE_DIR, `${sample.key}.json`), 'utf8'))
      caches[sample.key] = { capturedAt: cache.capturedAt, model: cache.model }
    } catch {
      // a sample without captured research replays nothing
    }
  }

  const snapshot: Snapshot = {
    version: 1,
    capturedAt: new Date().toISOString(),
    projects: projects.map((p) => ({ ...p, createdAt: iso(p.createdAt) })),
    // no run survives into the static site, so work that was in flight reads as interrupted
    nodes: nodes.map((n) => ({ ...n, status: n.status === 'running' ? 'error' : n.status, createdAt: iso(n.createdAt) })),
    messages: messages.map((m) => ({ ...m, createdAt: iso(m.createdAt) })),
    comments: comments.map((c) => ({ ...c, createdAt: iso(c.createdAt) })),
    defenses: defenses.map((d) => ({
      ...d,
      status: d.status === 'active' || d.status === 'scoring' ? 'failed' : d.status,
      error: d.status === 'active' || d.status === 'scoring' ? 'interrupted' : d.error,
      servedAt: iso(d.servedAt),
      createdAt: iso(d.createdAt),
      finishedAt: d.finishedAt ? iso(d.finishedAt) : null,
    })),
    files,
    caches,
  }

  await fs.mkdir(path.dirname(path.join(ROOT, SNAPSHOT_FILE)), { recursive: true })
  await fs.writeFile(path.join(ROOT, SNAPSHOT_FILE), JSON.stringify(snapshot))
  const fileCount = Object.values(files).reduce((a, l) => a + l.length, 0)
  console.log(
    `snapshot: ${projects.length} projects, ${nodes.length} nodes, ${comments.length} comments, ${defenses.length} defenses, ${fileCount} workspace files`,
  )
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())

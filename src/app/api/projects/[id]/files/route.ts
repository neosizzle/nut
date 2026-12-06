import { NextRequest, NextResponse } from 'next/server'
import fs from 'node:fs/promises'
import path from 'node:path'
import JSZip from 'jszip'
import { WORKSPACE_ROOT } from '@/lib/pipeline/runner'

export const dynamic = 'force-dynamic'

const SKIP = new Set(['node_modules', '.git', '.next'])

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
}

/** True when `target` is `root` itself or sits inside it. */
function within(root: string, target: string) {
  return target === root || target.startsWith(root + path.sep)
}

async function walk(dir: string, base: string, out: string[] = []) {
  let entries
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const e of entries) {
    if (SKIP.has(e.name)) continue
    const full = path.join(dir, e.name)
    if (e.isDirectory()) await walk(full, base, out)
    else out.push(path.relative(base, full))
  }
  return out
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const q = req.nextUrl.searchParams

  const projectRoot = path.join(WORKSPACE_ROOT, id)
  // `node` scopes to one build's output; without it, the whole project workspace
  const nodeId = q.get('node')
  const root = nodeId ? path.resolve(projectRoot, nodeId) : projectRoot
  if (!within(projectRoot, root)) {
    return NextResponse.json({ error: 'outside workspace' }, { status: 400 })
  }

  if (q.has('zip')) {
    const files = await walk(root, root)
    if (files.length === 0) {
      return NextResponse.json({ error: 'nothing to download' }, { status: 404 })
    }
    const zip = new JSZip()
    for (const rel of files) zip.file(rel, await fs.readFile(path.join(root, rel)))
    const body = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' })
    return new Response(body, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="nut-build-${(nodeId ?? id).slice(-8)}.zip"`,
      },
    })
  }

  const wanted = q.get('path')
  if (wanted) {
    // never serve anything outside the scoped workspace
    const target = path.resolve(root, wanted)
    if (!within(root, target)) {
      return NextResponse.json({ error: 'outside workspace' }, { status: 400 })
    }

    const type = TYPES[path.extname(target).toLowerCase()] ?? 'application/octet-stream'
    const download = q.has('download')

    if (download || q.has('raw')) {
      let body: Buffer
      try {
        body = await fs.readFile(target)
      } catch {
        return NextResponse.json({ error: 'unreadable' }, { status: 404 })
      }
      // copy into a fresh buffer so the response body is a plain ArrayBuffer
      return new Response(new Uint8Array(body).buffer as ArrayBuffer, {
        headers: {
          'Content-Type': type,
          'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${path.basename(target)}"`,
          // agent-written HTML opens in a sandbox with an opaque origin, so a
          // generated deck can run its own scripts but cannot reach this app
          'Content-Security-Policy': 'sandbox allow-scripts allow-popups allow-downloads',
        },
      })
    }

    try {
      return NextResponse.json({ path: wanted, content: await fs.readFile(target, 'utf8') })
    } catch {
      return NextResponse.json({ error: 'unreadable' }, { status: 404 })
    }
  }

  return NextResponse.json({ files: (await walk(root, root)).sort() })
}

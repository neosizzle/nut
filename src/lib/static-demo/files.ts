/**
 * Opening and downloading workspace files without a server. Files published
 * with the site keep their real URL, so a prototype's relative links still
 * resolve; files written in memory get a blob URL.
 */
import JSZip from 'jszip'
import { fileKey, readBytes, storeSync } from './store'

const blobs = new Map<string, { body: string; url: string }>()

const TYPES: Record<string, string> = {
  html: 'text/html;charset=utf-8',
  css: 'text/css;charset=utf-8',
  js: 'text/javascript;charset=utf-8',
  json: 'application/json;charset=utf-8',
  md: 'text/plain;charset=utf-8',
  txt: 'text/plain;charset=utf-8',
  csv: 'text/csv;charset=utf-8',
  svg: 'image/svg+xml',
}

/** A URL for one file, or null when it does not exist. */
export function fileHref(projectId: string, nodeId: string, path: string): string | null {
  const entry = storeSync()?.files.get(fileKey(projectId, nodeId))?.get(path)
  if (!entry) return null
  if ('url' in entry) return entry.url

  const key = `${projectId}/${nodeId}/${path}`
  const cached = blobs.get(key)
  if (cached?.body === entry.body) return cached.url
  if (cached) URL.revokeObjectURL(cached.url)
  const ext = path.split('.').pop()?.toLowerCase() ?? ''
  const url = URL.createObjectURL(new Blob([entry.body], { type: TYPES[ext] ?? 'text/plain;charset=utf-8' }))
  blobs.set(key, { body: entry.body, url })
  return url
}

/** Zips a build's folder in the browser and hands it to the viewer. */
export async function downloadZip(projectId: string, nodeId: string) {
  const dir = storeSync()?.files.get(fileKey(projectId, nodeId))
  if (!dir?.size) return
  const zip = new JSZip()
  for (const [path, entry] of dir) zip.file(path, await readBytes(entry))
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `nut-build-${nodeId.slice(-8)}.zip`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

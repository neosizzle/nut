/**
 * Links to a project or a shared tree. The server renders any id; the static
 * build has pages only for what was in the snapshot, so anything created in
 * memory opens on the catch-all `memory` page instead.
 */
import { STATIC_DEMO } from './flag'
import { storeSync } from './store'

export const MEMORY = 'memory'

export function projectHref(id: string, runId?: string) {
  if (!STATIC_DEMO) return `/app/projects/${id}${runId ? `?run=${runId}` : ''}`
  if (storeSync()?.seededProjects.has(id)) return `/app/projects/${id}/${runId ? `?run=${runId}` : ''}`
  return `/app/projects/${MEMORY}/?id=${encodeURIComponent(id)}${runId ? `&run=${runId}` : ''}`
}

export function shareHref(token: string) {
  if (!STATIC_DEMO) return `/app/share/${token}`
  if (storeSync()?.seededTokens.has(token)) return `/app/share/${token}/`
  return `/app/share/${MEMORY}/?token=${encodeURIComponent(token)}`
}

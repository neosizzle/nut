/**
 * Fixture mode — set NUT_FIXTURES=1 to drive the whole UI with canned data,
 * no model calls and no cost. The canned data lives in fixtures-core.ts; this
 * wraps it with the server's filesystem.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { Action, StageCtx } from '@/lib/stages'
import { loadDemoCache } from './demo-cache'
import { fixtureFor as fixtureCore, type FixtureEmit } from './fixtures-core'

export { fixtureQuestions, fixtureScore, wait, type FixtureEmit } from './fixtures-core'

export const USE_FIXTURES = process.env.NUT_FIXTURES === '1'

/** Demo projects are simulated whatever the server was started with. */
export function simulated(project: { demo: boolean }) {
  return USE_FIXTURES || project.demo
}

export async function fixtureFor(action: Action, ctx: StageCtx, emit: FixtureEmit, workspace?: string, demo = false) {
  return fixtureCore(action, ctx, emit, {
    loadCache: loadDemoCache,
    write: workspace
      ? async (files) => {
          await fs.mkdir(workspace, { recursive: true })
          for (const [file, body] of files) await fs.writeFile(path.join(workspace, file), body)
        }
      : undefined,
  }, demo)
}

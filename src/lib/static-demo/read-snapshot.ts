import fs from 'node:fs/promises'
import path from 'node:path'
import { SNAPSHOT_FILE, type Snapshot } from './snapshot'

/** The snapshot the build script wrote, for listing which pages to prerender. */
export async function readSnapshot(): Promise<Snapshot> {
  return JSON.parse(await fs.readFile(path.join(process.cwd(), SNAPSHOT_FILE), 'utf8'))
}

import { NextRequest } from 'next/server'
import { subscribe } from '@/lib/pipeline/jobs'

export const dynamic = 'force-dynamic'
export const maxDuration = 3600

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const encoder = new TextEncoder()

  let finished = false
  let unsub: (() => void) | null = null
  let close = () => {}

  const stream = new ReadableStream({
    start(controller) {
      close = () => {
        if (finished) return
        finished = true
        unsub?.()
        try {
          controller.close()
        } catch {
          /* already closed */
        }
      }

      // `subscribe` replays buffered events synchronously, so this handler can
      // run before `subscribe` returns — it must never reference `unsub` eagerly.
      unsub = subscribe(id, (event) => {
        if (finished) return
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`))
        } catch {
          close()
          return
        }
        if (event.kind === 'done' || event.kind === 'error') close()
      })

      // a run that had already finished replayed its whole log above
      if (finished) unsub()
    },
    cancel() {
      // the client navigated away mid-run
      close()
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  })
}

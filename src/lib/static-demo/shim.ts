/**
 * Points the page's /api/* traffic at the in-browser API. Installed once, when
 * the static build's root layout loads; everything else goes to the network.
 */
import type { JobEvent } from '@/lib/pipeline/jobs'
import { handleApi } from './api'
import { subscribeRun } from './runner'

function isApi(url: URL) {
  return url.origin === window.location.origin && url.pathname.startsWith('/api/')
}

/** Just enough of EventSource for the run log: onmessage, onerror, close. */
class RunEventSource {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSED = 2
  readonly url: string
  readonly withCredentials = false
  readyState = 0
  onopen: ((e: Event) => void) | null = null
  onmessage: ((e: MessageEvent) => void) | null = null
  onerror: ((e: Event) => void) | null = null
  private unsub: (() => void) | null = null

  constructor(url: string | URL) {
    this.url = new URL(url, window.location.href).href
    const match = new URL(this.url).pathname.match(/^\/api\/runs\/([^/]+)\/stream$/)
    // handlers are attached after construction, so start on the next tick
    setTimeout(() => {
      if (this.readyState === 2) return
      if (!match) {
        this.readyState = 2
        this.onerror?.(new Event('error'))
        return
      }
      this.readyState = 1
      this.onopen?.(new Event('open'))
      const unsub = subscribeRun(match[1], (event: JobEvent) => {
        if (this.readyState === 2) return
        this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(event) }))
      })
      // a finished run replays its whole log, and the handler closes us mid-replay
      if (this.readyState === 2) unsub()
      else this.unsub = unsub
    }, 0)
  }

  close() {
    this.readyState = 2
    this.unsub?.()
    this.unsub = null
  }

  addEventListener() {}
  removeEventListener() {}
  dispatchEvent() {
    return false
  }
}

// prerendering evaluates this module on the server too, where there is nothing to patch
const w = typeof window === 'undefined' ? null : (window as typeof window & { __nutStaticShim?: boolean })

if (w && !w.__nutStaticShim) {
  w.__nutStaticShim = true
  const network = window.fetch.bind(window)
  const NativeEventSource = window.EventSource

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    if (!isApi(url)) return network(input, init)

    let body: Record<string, unknown> = {}
    const text = request.method === 'GET' || request.method === 'HEAD' ? '' : await request.text()
    try {
      const parsed = text ? JSON.parse(text) : {}
      if (parsed && typeof parsed === 'object') body = parsed
    } catch {
      // a malformed body reads as empty, like the server's .catch(() => ({}))
    }

    const { status, json } = await handleApi(request.method, url, body)
    return new Response(JSON.stringify(json), { status, headers: { 'Content-Type': 'application/json' } })
  }

  window.EventSource = function (url: string | URL, init?: EventSourceInit) {
    const target = new URL(url, window.location.href)
    return isApi(target) ? new RunEventSource(target) : new NativeEventSource(url, init)
  } as unknown as typeof EventSource
}

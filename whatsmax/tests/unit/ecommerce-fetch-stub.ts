import { vi } from "vitest"

/**
 * Tiny `fetch` stub for the ecommerce client unit tests — the equivalent of
 * Laravel's Http::fake(). Routes are matched in order by substring/RegExp on the
 * full URL; every request is recorded. Nothing ever touches the network: an
 * unmatched URL throws.
 */

export interface StubResponse {
  status?: number
  body?: unknown
  headers?: Record<string, string>
}

export interface RecordedRequest {
  url: URL
  method: string
  headers: Record<string, string>
  body: unknown
}

type Responder = StubResponse | ((req: RecordedRequest) => StubResponse)

export function stubFetch(routes: Array<[string | RegExp, Responder | Responder[]]>) {
  const requests: RecordedRequest[] = []
  const queues = new Map<number, Responder[]>()

  const impl = async (input: unknown, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input))
    let body: unknown = null
    if (typeof init?.body === "string") {
      try {
        body = JSON.parse(init.body)
      } catch {
        body = init.body
      }
    }
    const req: RecordedRequest = {
      url,
      method: init?.method ?? "GET",
      headers: (init?.headers ?? {}) as Record<string, string>,
      body,
    }
    requests.push(req)

    for (let i = 0; i < routes.length; i++) {
      const [matcher, responder] = routes[i]
      const hit = typeof matcher === "string" ? url.toString().includes(matcher) : matcher.test(url.toString())
      if (!hit) continue

      let chosen: Responder
      if (Array.isArray(responder)) {
        // Sequence: consume one per call, repeating the last.
        const queue = queues.get(i) ?? [...responder]
        queues.set(i, queue)
        chosen = queue.length > 1 ? queue.shift()! : queue[0]
      } else {
        chosen = responder
      }

      const r = typeof chosen === "function" ? chosen(req) : chosen
      return new Response(r.body === undefined ? "" : JSON.stringify(r.body), {
        status: r.status ?? 200,
        headers: r.headers ?? {},
      })
    }
    throw new Error(`stubFetch: unexpected request ${req.method} ${url.toString()}`)
  }

  vi.stubGlobal("fetch", vi.fn(impl))
  return { requests }
}

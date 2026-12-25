/**
 * Minimal fetch wrapper shared by the store connectors. Mirrors the ergonomics
 * of Laravel's Http facade (timeout, base URL, JSON decode, header access) used
 * by ShopifyClient / WooClient / BigCommerceClient.
 */

export interface HttpResponse {
  status: number
  ok: boolean
  /** Parsed JSON body (null when the body is empty or not JSON). */
  json: unknown
  /** Raw text body. */
  text: string
  headers: Headers
}

export interface HttpOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE"
  headers?: Record<string, string>
  /** JSON body — serialized and sent with Content-Type: application/json. */
  json?: unknown
  /** Query params appended to the URL. */
  query?: Record<string, string | number | boolean | null | undefined>
  /** Basic-auth credentials (WooCommerce consumer key/secret). */
  basicAuth?: { username: string; password: string }
  timeoutMs?: number
}

function buildUrl(url: string, query?: HttpOptions["query"]): string {
  if (!query) return url
  const u = new URL(url)
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null) continue
    u.searchParams.set(k, String(v))
  }
  return u.toString()
}

/**
 * Perform an HTTP request against an absolute URL. Never throws on non-2xx —
 * callers inspect `ok`/`status` (matching the Laravel clients, which decide
 * per-endpoint whether to throw for retry or return a soft failure).
 */
export async function httpRequest(url: string, opts: HttpOptions = {}): Promise<HttpResponse> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(opts.headers ?? {}),
  }

  let body: string | undefined
  if (opts.json !== undefined) {
    body = JSON.stringify(opts.json)
    headers["Content-Type"] = headers["Content-Type"] ?? "application/json"
  }

  if (opts.basicAuth) {
    const token = Buffer.from(`${opts.basicAuth.username}:${opts.basicAuth.password}`).toString("base64")
    headers["Authorization"] = `Basic ${token}`
  }

  const res = await fetch(buildUrl(url, opts.query), {
    method: opts.method ?? "GET",
    headers,
    body,
    signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
  })

  const text = await res.text()
  let json: unknown = null
  if (text) {
    try {
      json = JSON.parse(text)
    } catch {
      json = null
    }
  }

  return { status: res.status, ok: res.ok, json, text, headers: res.headers }
}

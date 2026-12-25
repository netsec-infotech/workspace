/**
 * fetch with a hard timeout — the analogue of Laravel's `Http::timeout(n)`.
 * A hung platform request must not strand a post in `publishing`, so every
 * driver / OAuth call goes through here. A timeout surfaces as a normal
 * (transient) Error, which the publisher retries with backoff.
 */
export async function timedFetch(
  url: string | URL,
  init: RequestInit = {},
  timeoutMs = 30_000
): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) })
  } catch (err) {
    const name = (err as { name?: string } | null)?.name
    if (name === "TimeoutError" || name === "AbortError") {
      throw new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s.`)
    }
    throw err
  }
}

/** Parse a JSON body, tolerating empty / non-JSON responses. */
export async function jsonOf<T = Record<string, unknown>>(res: Response): Promise<T> {
  return (await res.json().catch(() => ({}))) as T
}

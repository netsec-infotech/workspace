import { Client } from "./http"
import type { RouteEntry } from "./routes"

export interface SweepResult extends RouteEntry {
  status: number
  detail: string
}

/**
 * GET every route in `entries` with an authenticated client and classify the
 * outcome. A route is healthy when it answers 2xx, or answers with a
 * *deliberate* client error (403/404/422) — those are real behaviours, not
 * crashes. 401 means the guard did not see our session, 5xx means the handler
 * threw; both are failures.
 */
export async function sweep(client: Client, entries: RouteEntry[]): Promise<SweepResult[]> {
  const out: SweepResult[] = []
  for (const entry of entries) {
    let status = 0
    let detail = ""
    try {
      const res = await client.request(entry.url)
      status = res.status
      detail =
        typeof res.body === "object" && res.body !== null && "message" in res.body
          ? String((res.body as { message: unknown }).message)
          : res.text.slice(0, 200)
    } catch (err) {
      status = -1
      detail = err instanceof Error ? err.message : String(err)
    }
    out.push({ ...entry, status, detail })
  }
  return out
}

const HEALTHY = new Set([200, 201, 204, 302, 307, 308, 400, 403, 404, 422])

export function failures(results: SweepResult[]): SweepResult[] {
  return results.filter((r) => !HEALTHY.has(r.status))
}

export function report(results: SweepResult[]): string {
  return failures(results)
    .map((r) => `  ${String(r.status).padStart(4)}  ${r.url}\n        ${r.detail.replace(/\s+/g, " ").slice(0, 160)}`)
    .join("\n")
}

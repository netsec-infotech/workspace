import "server-only"
import { cache } from "react"
import { tryRedis } from "@/lib/redis"

/**
 * The `i18n_version` stamp — Translation::invalidateCache() /
 * I18nFileService::invalidateCache() in Laravel. Every dictionary and registry
 * cache in this process is keyed on it, so bumping it after an admin edit makes
 * the next request rebuild. The stamp is shared through Redis (best effort) so
 * a multi-process deployment invalidates too, and kept in memory so a single
 * process — or one without Redis — still sees its own edits instantly.
 */
const REDIS_KEY = "i18n:version"
const POLL_MS = 5_000
const BACKOFF_MS = 30_000
const REDIS_TIMEOUT_MS = 300

type State = { version: string; polledAt: number; redisDownUntil: number }
const g = globalThis as unknown as { __i18nVersion?: State }
const state: State = (g.__i18nVersion ??= { version: "0", polledAt: 0, redisDownUntil: 0 })

async function pollRedis(now: number): Promise<void> {
  if (now < state.redisDownUntil) return
  const remote = await tryRedis((r) => r.get(REDIS_KEY), undefined, REDIS_TIMEOUT_MS)
  state.polledAt = now
  if (remote === undefined) {
    state.redisDownUntil = now + BACKOFF_MS
    return
  }
  // Highest stamp wins — a local bump that has not reached Redis yet is kept.
  if (remote && remote > state.version) state.version = remote
}

/** Current stamp — memoised per request, Redis polled at most every 5s. */
export const i18nVersion = cache(async (): Promise<string> => {
  const now = Date.now()
  if (now - state.polledAt >= POLL_MS) await pollRedis(now)
  return state.version
})

/** Bump the stamp after any locales/translations mutation. */
export async function invalidateI18nCache(): Promise<void> {
  const next = String(Math.max(Date.now(), Number(state.version) + 1))
  state.version = next
  state.polledAt = Date.now()
  await tryRedis((r) => r.set(REDIS_KEY, next), undefined, REDIS_TIMEOUT_MS)
}

/** Small memo keyed on the version stamp; entries from an older stamp are dropped. */
export function versionedMemo<T>() {
  let version = ""
  const entries = new Map<string, T>()
  return {
    get(v: string, key: string): T | undefined {
      if (v !== version) {
        entries.clear()
        version = v
      }
      return entries.get(key)
    },
    set(v: string, key: string, value: T): T {
      if (v !== version) {
        entries.clear()
        version = v
      }
      entries.set(key, value)
      return value
    },
  }
}

import { cache } from "react"
import { tryRedis } from "@/lib/redis"

/**
 * Version stamp for the `system_settings`-backed caches (branding and the
 * landing/site-content settings) — the same trick `src/i18n/cache.ts` uses for
 * translations, and the equivalent of Laravel invalidating its forever-cache on
 * save.
 *
 * A plain module-level cache is not enough here: Next bundles route handlers and
 * page renders separately, so the copy an admin PUT resets is not necessarily
 * the copy the public page reads, and a multi-process deployment never shares
 * one at all. Keying every cached value on a stamp that travels through Redis
 * fixes both, while the in-memory value keeps a single process (or one with no
 * Redis) invalidating itself instantly.
 */
const REDIS_KEY = "settings:version"
const POLL_MS = 2_000
const BACKOFF_MS = 30_000
const REDIS_TIMEOUT_MS = 300

type State = { version: string; polledAt: number; redisDownUntil: number }
const g = globalThis as unknown as { __settingsVersion?: State }
const state: State = (g.__settingsVersion ??= { version: "0", polledAt: 0, redisDownUntil: 0 })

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

/** Current stamp — memoised per request, Redis polled at most every 2s. */
export const settingsVersion = cache(async (): Promise<string> => {
  const now = Date.now()
  if (now - state.polledAt >= POLL_MS) await pollRedis(now)
  return state.version
})

/** Bump the stamp after any settings mutation (branding, general, landing). */
export async function invalidateSettingsCache(): Promise<void> {
  const next = String(Math.max(Date.now(), Number(state.version) + 1))
  state.version = next
  state.polledAt = Date.now()
  await tryRedis((r) => r.set(REDIS_KEY, next), undefined, REDIS_TIMEOUT_MS)
}

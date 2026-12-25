import { randomToken } from "@/lib/crypto"
import { tryRedis } from "@/lib/redis"
import { quickRedis } from "@/lib/rate-limit"

/**
 * Active-session registry + revocation list backed by Redis.
 *
 * NextAuth uses a stateless JWT strategy (see auth.config.ts), so there is no
 * server-side session table to enumerate like Laravel's `sessions` table. Every
 * sign-in mints a session id (`sid`, the JWT's jti equivalent) that is stored in
 * the JWT and recorded here with its device metadata.
 *
 * Revocation is REAL (mirrors Auth/SessionController::destroy +
 * `logoutOtherDevices`): revoking writes the sid to a denylist, and "revoke all
 * others" additionally writes a per-user cut-off so JWTs minted before it (even
 * ones that predate the registry or fell off the capped list) stop working.
 * `getCurrentUser()` consults `isSessionRevoked()` on every request.
 *
 * Redis being down fails OPEN (sessions stay valid) and never blocks — the check
 * goes through the short-timeout/breaker `quickRedis` helper.
 */

export interface SessionEntry {
  id: string
  ua: string
  ip: string
  at: string // ISO timestamp
}

const MAX_ENTRIES = 25
const TTL_SECONDS = 60 * 60 * 24 * 30 // 30 days

function key(userId: number): string {
  return `auth:sessions:${userId}`
}

function revokedKey(sid: string): string {
  return `auth:revoked:${sid}`
}

function cutoffKey(userId: number): string {
  return `auth:revoked-before:${userId}`
}

/**
 * Record a fresh login and return its session id. The id is always returned —
 * even when Redis is unreachable — because it is embedded in the JWT.
 */
export async function recordLogin(
  userId: number,
  meta: { ua?: string | null; ip?: string | null }
): Promise<string> {
  const id = randomToken(12)
  const entry: SessionEntry = {
    id,
    ua: (meta.ua || "Unknown device").slice(0, 512),
    ip: (meta.ip || "").slice(0, 64),
    at: new Date().toISOString(),
  }
  await tryRedis(async (redis) => {
    await redis.lpush(key(userId), JSON.stringify(entry))
    await redis.ltrim(key(userId), 0, MAX_ENTRIES - 1)
    await redis.expire(key(userId), TTL_SECONDS)
  }, undefined)
  return id
}

/**
 * Whether a JWT's session has been revoked. `loginAt` is the epoch-ms sign-in
 * time stored in the JWT (0 for tokens minted before session ids existed).
 */
export async function isSessionRevoked(
  userId: number,
  sid: string | null | undefined,
  loginAt: number | null | undefined
): Promise<boolean> {
  const keys = [cutoffKey(userId)]
  if (sid) keys.push(revokedKey(sid))
  const values = await quickRedis((redis) => redis.mget(...keys))
  if (!values) return false // Redis down — fail open.
  if (sid && values[1]) return true
  return isBeforeCutoff(values[0], sid, loginAt)
}

/** Pure cut-off rule: revoked when signed in before the cut-off and not the kept session. */
export function isBeforeCutoff(
  raw: string | null | undefined,
  sid: string | null | undefined,
  loginAt: number | null | undefined
): boolean {
  if (!raw) return false
  try {
    const cutoff = JSON.parse(raw) as { ts?: number; keep?: string | null }
    if (typeof cutoff.ts !== "number") return false
    if (sid && cutoff.keep === sid) return false
    return (loginAt ?? 0) < cutoff.ts
  } catch {
    return false
  }
}

/** List the recorded sessions for a user (newest first). Never throws. */
export async function listSessions(userId: number): Promise<SessionEntry[]> {
  return tryRedis(async (redis) => {
    const rows = await redis.lrange(key(userId), 0, MAX_ENTRIES - 1)
    return rows
      .map((r) => {
        try {
          return JSON.parse(r) as SessionEntry
        } catch {
          return null
        }
      })
      .filter((e): e is SessionEntry => !!e)
  }, [])
}

/** Revoke a single session: denylist its id and drop the entry. True if it was listed. */
export async function revokeSession(userId: number, id: string): Promise<boolean> {
  try {
    const entries = await listSessions(userId)
    if (!entries.some((e) => e.id === id)) return false
    await tryRedis((redis) => redis.set(revokedKey(id), "1", "EX", TTL_SECONDS), null)
    await rewrite(
      userId,
      entries.filter((e) => e.id !== id)
    )
    return true
  } catch {
    return false
  }
}

/**
 * Revoke every session except `keepSid` (the caller's). Returns false when the
 * revocation could not be persisted (Redis down), so the API can say so instead
 * of reporting a revoke that did not happen.
 */
export async function revokeOtherSessions(userId: number, keepSid?: string | null): Promise<boolean> {
  const entries = await listSessions(userId)
  const cutoff = JSON.stringify({ ts: Date.now(), keep: keepSid ?? null })
  const stored = await tryRedis(async (redis) => {
    const pipeline = redis.multi()
    pipeline.set(cutoffKey(userId), cutoff, "EX", TTL_SECONDS)
    for (const e of entries) {
      if (e.id !== keepSid) pipeline.set(revokedKey(e.id), "1", "EX", TTL_SECONDS)
    }
    await pipeline.exec()
    return true
  }, false)
  if (!stored) return false
  await rewrite(
    userId,
    entries.filter((e) => e.id === keepSid)
  )
  return true
}

/** Remove every recorded session for a user (e.g. on account deletion). */
export async function clearSessions(userId: number): Promise<void> {
  await tryRedis((redis) => redis.del(key(userId)), 0)
}

async function rewrite(userId: number, entries: SessionEntry[]): Promise<void> {
  await tryRedis(async (redis) => {
    await redis.del(key(userId))
    if (entries.length) {
      // lpush reverses order, so push oldest-first to preserve newest-first reads.
      for (let i = entries.length - 1; i >= 0; i--) {
        await redis.lpush(key(userId), JSON.stringify(entries[i]))
      }
      await redis.expire(key(userId), TTL_SECONDS)
    }
  }, undefined)
}

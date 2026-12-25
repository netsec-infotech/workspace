/**
 * Per-account session ownership lock.
 *
 * ⚠️ This is deliberately NOT `acquireTaskLock` from src/scheduler/lock.ts, and
 * the difference is the whole point: that lock FAILS OPEN when Redis is
 * unreachable, because a missed billing sweep is worse than a double one.
 *
 * Here the trade runs the other way. Two gateways holding the same WhatsApp
 * session do not merely duplicate work — each one's connection kicks the other
 * off (DisconnectReason.connectionReplaced), producing an endless reconnect
 * fight that breaks the inbox and looks exactly like abuse from WhatsApp's
 * side, which is how numbers get banned. So this lock FAILS CLOSED: no Redis,
 * no session.
 *
 * Do not "unify" these two files.
 */

import { randomUUID } from "node:crypto"
import type { Redis } from "ioredis"
import { GATEWAY_OWNER_PREFIX, OWNER_LOCK_TTL_SECONDS } from "@/modules/whatsapp-qr/constants"

/** Release only if we still hold it — never delete another owner's lock. */
const RELEASE_SCRIPT = `
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("DEL", KEYS[1])
end
return 0
`

/** Renew only if we still hold it; a lost lock must not be silently reclaimed. */
const RENEW_SCRIPT = `
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("EXPIRE", KEYS[1], ARGV[2])
end
return 0
`

export interface OwnerLock {
  /** Extend the lease. Returns false if we no longer hold it — stop the session. */
  renew(): Promise<boolean>
  release(): Promise<void>
  readonly token: string
}

export type AcquireOutcome =
  | { status: "acquired"; lock: OwnerLock }
  /** Another gateway owns this account. */
  | { status: "held" }
  /** Redis unreachable. Fail closed — do not start the session. */
  | { status: "unavailable"; error: string }

const COMMAND_TIMEOUT_MS = Number(process.env.REDIS_COMMAND_TIMEOUT_MS || 2000)

/** Race a Redis command against a ceiling; rejects rather than hanging forever. */
async function withTimeout<T>(promise: Promise<T>, timeoutMs = COMMAND_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  void promise.catch(() => {})
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("redis command timed out")), timeoutMs)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

export function ownerKey(channelAccountId: number): string {
  return `${GATEWAY_OWNER_PREFIX}${channelAccountId}`
}

/**
 * Claim ownership of one account's session.
 *
 * @param gatewayId identifies this process in logs and in `owner_id`.
 */
export async function acquireOwnerLock(
  redis: Redis,
  channelAccountId: number,
  gatewayId: string,
  ttlSeconds = OWNER_LOCK_TTL_SECONDS
): Promise<AcquireOutcome> {
  const key = ownerKey(channelAccountId)
  // Token is per-acquisition, not per-gateway: a restarted gateway with the same
  // id must not be able to renew or release a lock it no longer owns.
  const token = `${gatewayId}:${randomUUID()}`

  let acquired: "OK" | null
  try {
    acquired = await withTimeout(redis.set(key, token, "EX", ttlSeconds, "NX"))
  } catch (err) {
    return { status: "unavailable", error: (err as Error).message }
  }

  if (acquired !== "OK") return { status: "held" }

  return {
    status: "acquired",
    lock: {
      token,
      async renew() {
        try {
          const result = await withTimeout(redis.eval(RENEW_SCRIPT, 1, key, token, ttlSeconds))
          return Number(result) === 1
        } catch {
          // Could not confirm we still own it. Report loss so the caller stops
          // the session rather than keeping a socket it may not be entitled to.
          return false
        }
      },
      async release() {
        try {
          await withTimeout(redis.eval(RELEASE_SCRIPT, 1, key, token))
        } catch {
          // The lock expires on its own; a failed release is not worth throwing.
        }
      },
    },
  }
}

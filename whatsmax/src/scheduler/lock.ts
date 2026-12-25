import { randomUUID } from "node:crypto"

/**
 * Cross-process / cross-server overlap guard for scheduled tasks — the port of
 * Laravel's `->withoutOverlapping()` + `->onOneServer()` (routes/console.php).
 *
 * The in-process `running` set in runner.ts only protects the long-lived
 * daemon. The crontab deployment (`scheduler:once`) starts a fresh process
 * every minute, and a multi-server deployment runs one scheduler per box, so
 * the guard has to live in Redis:
 *
 *  - run lock   `scheduler:lock:<task>`            SET NX EX <ttl>, released on
 *    finish with a compare-and-delete, extended while the task is still running.
 *    Stops a slow task from being started again on top of itself.
 *  - minute claim `scheduler:claim:<task>:<minute>` SET NX EX 1h, never released.
 *    Stops a second server from re-running a task that already finished on
 *    another box within the same scheduled minute (onOneServer).
 *
 * Redis being down must never stop the scheduler (billing expiry, trial mails
 * and pruning do not need Redis) and must never hang it: the shared connection
 * uses `maxRetriesPerRequest: null`, so a command issued while Redis is offline
 * waits forever. Every command here races a timeout and the guard FAILS OPEN —
 * the task runs, protected only by the in-process set, exactly as before.
 */

/** The three Redis calls the guard needs — satisfied by ioredis. */
export interface LockClient {
  set(
    key: string,
    value: string,
    secondsToken: "EX",
    seconds: number,
    nx: "NX"
  ): Promise<"OK" | null>
  eval(script: string, numKeys: number, ...args: (string | number)[]): Promise<unknown>
}

export type LockOutcome =
  /** We hold the lock; call `release()` when the task settles. */
  | { status: "acquired"; release: () => Promise<void> }
  /** Another process/server holds it (or already ran this minute) — skip. */
  | { status: "held"; reason: "running" | "claimed" }
  /** Redis unreachable or slow — run unguarded rather than not at all. */
  | { status: "unavailable"; release: () => Promise<void> }

export interface LockOptions {
  /** Seconds before an unreleased lock expires (crashed process). Default 30 min. */
  ttlSeconds?: number
  /** Per-command ceiling. Default 2s (REDIS_COMMAND_TIMEOUT_MS). */
  timeoutMs?: number
  /** Scheduled minute being run — enables the onOneServer claim. */
  now?: Date
  /** Injected client (tests); defaults to the shared ioredis connection. */
  client?: LockClient
}

export const DEFAULT_LOCK_TTL_SECONDS = 30 * 60
const CLAIM_TTL_SECONDS = 60 * 60

const RELEASE_SCRIPT =
  'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end'
const EXTEND_SCRIPT =
  'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("expire", KEYS[1], ARGV[2]) else return 0 end'

const TIMED_OUT = Symbol("timeout")

/** Race a Redis command against a timer; never rejects. */
async function bounded<T>(op: () => Promise<T>, timeoutMs: number): Promise<T | typeof TIMED_OUT> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const command = op()
    // A late rejection after the race is lost must not crash the process.
    void command.catch(() => {})
    return await Promise.race([
      command,
      new Promise<typeof TIMED_OUT>((resolve) => {
        timer = setTimeout(() => resolve(TIMED_OUT), timeoutMs)
      }),
    ])
  } catch {
    return TIMED_OUT
  } finally {
    if (timer) clearTimeout(timer)
  }
}

export function lockKey(task: string): string {
  return `scheduler:lock:${task}`
}

/** `scheduler:claim:<task>:<YYYYMMDDHHmm>` in UTC so every server agrees. */
export function claimKey(task: string, now: Date): string {
  const minute = now.toISOString().slice(0, 16).replace(/[-T:]/g, "")
  return `scheduler:claim:${task}:${minute}`
}

async function defaultClient(): Promise<LockClient> {
  const { getRedis } = await import("@/lib/redis")
  return getRedis() as unknown as LockClient
}

export async function acquireTaskLock(task: string, options: LockOptions = {}): Promise<LockOutcome> {
  const ttl = options.ttlSeconds ?? DEFAULT_LOCK_TTL_SECONDS
  const timeoutMs = options.timeoutMs ?? Number(process.env.REDIS_COMMAND_TIMEOUT_MS || 2000)
  const noop = async () => {}

  let client: LockClient
  try {
    client = options.client ?? (await defaultClient())
  } catch {
    return { status: "unavailable", release: noop }
  }

  const token = randomUUID()
  const key = lockKey(task)

  const got = await bounded(() => client.set(key, token, "EX", ttl, "NX"), timeoutMs)
  if (got === TIMED_OUT) return { status: "unavailable", release: noop }
  if (got !== "OK") return { status: "held", reason: "running" }

  const releaseLock = async () => {
    await bounded(() => client.eval(RELEASE_SCRIPT, 1, key, token), timeoutMs)
  }

  if (options.now) {
    const claimed = await bounded(
      () => client.set(claimKey(task, options.now!), token, "EX", CLAIM_TTL_SECONDS, "NX"),
      timeoutMs
    )
    if (claimed !== TIMED_OUT && claimed !== "OK") {
      await releaseLock()
      return { status: "held", reason: "claimed" }
    }
  }

  // Keep the lock alive while a long task is still running, so the TTL only
  // ever matters for a process that died without releasing.
  const extendEvery = Math.max(1, Math.floor(ttl / 3)) * 1000
  const timer = setInterval(() => {
    void bounded(() => client.eval(EXTEND_SCRIPT, 1, key, token, ttl), timeoutMs)
  }, extendEvery)
  timer.unref?.()

  let released = false
  return {
    status: "acquired",
    release: async () => {
      if (released) return
      released = true
      clearInterval(timer)
      await releaseLock()
    },
  }
}

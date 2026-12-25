import IORedis, { type Redis } from "ioredis"

/**
 * Shared ioredis connection (used by BullMQ and app-level caching).
 * Lazily created so a missing/offline Redis never breaks `next build` or
 * routes that don't touch the queue.
 */

const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined
  blockingRedis: Redis[] | undefined
  blockingCursor: number | undefined
}

export function getRedis(): Redis {
  if (!globalForRedis.redis) {
    globalForRedis.redis = new IORedis(
      process.env.REDIS_URL || "redis://127.0.0.1:6379",
      {
        maxRetriesPerRequest: null, // required by BullMQ
        enableReadyCheck: false,
        lazyConnect: true,
      }
    )
    globalForRedis.redis.on("error", (err) => {
      // Avoid unhandled error spam when Redis is down in dev.
      if (process.env.NODE_ENV === "development") {
        console.warn("[redis] connection error:", err.message)
      }
    })
  }
  return globalForRedis.redis
}

/** How many connections back the blocking pool. */
const BLOCKING_POOL_SIZE = Number(process.env.REDIS_BLOCKING_POOL_SIZE || 4)

/**
 * A connection for BLOCKING commands (BRPOP / BLPOP / XREAD BLOCK).
 *
 * These must never run on the connection `getRedis()` returns. That one is
 * shared with BullMQ and every `tryRedis` caller, and a blocking command holds
 * the socket for its whole timeout — a single 20-second BRPOP would stall every
 * queue operation and every cache read in the process.
 *
 * Round-robins over a small pool so concurrent waiters don't serialize behind
 * each other. Callers still need their own wall-clock timeout: BRPOP's timeout
 * argument only covers "no value arrived", not "Redis is unreachable", and
 * `maxRetriesPerRequest: null` means an offline command waits forever.
 */
export function getBlockingRedis(): Redis {
  if (!globalForRedis.blockingRedis) {
    globalForRedis.blockingRedis = Array.from({ length: BLOCKING_POOL_SIZE }, () => {
      const conn = new IORedis(process.env.REDIS_URL || "redis://127.0.0.1:6379", {
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
        lazyConnect: true,
      })
      conn.on("error", (err) => {
        if (process.env.NODE_ENV === "development") {
          console.warn("[redis:blocking] connection error:", err.message)
        }
      })
      return conn
    })
    globalForRedis.blockingCursor = 0
  }
  const pool = globalForRedis.blockingRedis
  const i = (globalForRedis.blockingCursor ?? 0) % pool.length
  globalForRedis.blockingCursor = i + 1
  return pool[i]
}

/** Close the blocking pool (process shutdown only). */
export async function closeBlockingRedis(): Promise<void> {
  const pool = globalForRedis.blockingRedis
  if (!pool) return
  globalForRedis.blockingRedis = undefined
  await Promise.allSettled(pool.map((c) => c.quit()))
}

/**
 * Hard ceiling for a best-effort Redis command. The shared connection is
 * configured with `maxRetriesPerRequest: null` (BullMQ requires it), which means
 * commands issued while Redis is unreachable sit in the offline queue *forever*
 * instead of rejecting — a plain try/catch never fires. Anything on a request
 * path must therefore race the command against a timeout.
 */
const COMMAND_TIMEOUT_MS = Number(process.env.REDIS_COMMAND_TIMEOUT_MS || 2000)

/**
 * Run a best-effort Redis operation. Resolves with `fallback` if Redis is down,
 * slow, or errors. Never throws and never blocks longer than the timeout.
 */
export async function tryRedis<T>(
  op: (redis: Redis) => Promise<T>,
  fallback: T,
  timeoutMs: number = COMMAND_TIMEOUT_MS
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const command = op(getRedis())
    // Keep a late rejection (after the race is lost) from becoming an
    // unhandled rejection that crashes the process.
    void command.catch(() => {})
    return await Promise.race([
      command,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("redis command timed out")), timeoutMs)
      }),
    ])
  } catch {
    return fallback
  } finally {
    if (timer) clearTimeout(timer)
  }
}

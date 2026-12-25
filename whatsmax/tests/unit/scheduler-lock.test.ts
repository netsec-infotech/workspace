import { describe, it, expect } from "vitest"
import { acquireTaskLock, claimKey, lockKey, type LockClient } from "@/scheduler/lock"

/**
 * The Redis overlap guard (withoutOverlapping + onOneServer). Exercised against
 * a tiny in-memory implementation of the two Redis commands it uses — the
 * same SET NX EX / compare-and-delete semantics a real server has — and
 * against a client that never answers, which is what an unreachable Redis
 * looks like through ioredis with maxRetriesPerRequest: null.
 */

class MemoryRedis implements LockClient {
  store = new Map<string, { value: string; expiresAt: number }>()

  async set(key: string, value: string, _ex: "EX", seconds: number) {
    const existing = this.store.get(key)
    if (existing && existing.expiresAt > Date.now()) return null
    this.store.set(key, { value, expiresAt: Date.now() + seconds * 1000 })
    return "OK" as const
  }

  async eval(script: string, _numKeys: number, ...args: (string | number)[]) {
    const [key, token, ttl] = args as [string, string, number?]
    const row = this.store.get(key)
    if (!row || row.value !== token) return 0
    if (script.includes('"del"')) {
      this.store.delete(key)
      return 1
    }
    row.expiresAt = Date.now() + Number(ttl) * 1000
    return 1
  }
}

class DeadRedis implements LockClient {
  set(): Promise<"OK" | null> {
    return new Promise(() => {})
  }
  eval(): Promise<unknown> {
    return new Promise(() => {})
  }
}

const NOW = new Date("2026-09-18T10:15:00Z")

describe("scheduler/lock", () => {
  it("acquires, blocks a second holder, and releases", async () => {
    const redis = new MemoryRedis()
    const first = await acquireTaskLock("billing-sync", { client: redis, ttlSeconds: 60 })
    expect(first.status).toBe("acquired")

    const second = await acquireTaskLock("billing-sync", { client: redis, ttlSeconds: 60 })
    expect(second).toEqual({ status: "held", reason: "running" })

    if (first.status === "acquired") await first.release()
    expect(redis.store.has(lockKey("billing-sync"))).toBe(false)

    const third = await acquireTaskLock("billing-sync", { client: redis, ttlSeconds: 60 })
    expect(third.status).toBe("acquired")
    if (third.status === "acquired") await third.release()
  })

  it("release is a compare-and-delete: an expired-and-retaken lock is not clobbered", async () => {
    const redis = new MemoryRedis()
    const first = await acquireTaskLock("weekly-digest", { client: redis, ttlSeconds: 60 })
    // Simulate the TTL running out under a crashed process, then a new holder.
    redis.store.delete(lockKey("weekly-digest"))
    const second = await acquireTaskLock("weekly-digest", { client: redis, ttlSeconds: 60 })
    expect(second.status).toBe("acquired")

    if (first.status === "acquired") await first.release()
    expect(redis.store.has(lockKey("weekly-digest"))).toBe(true)
    if (second.status === "acquired") await second.release()
  })

  it("onOneServer: the same scheduled minute is claimed once even after a fast release", async () => {
    const redis = new MemoryRedis()
    const serverA = await acquireTaskLock("billing-expire-trials", { client: redis, now: NOW, ttlSeconds: 60 })
    expect(serverA.status).toBe("acquired")
    if (serverA.status === "acquired") await serverA.release()

    const serverB = await acquireTaskLock("billing-expire-trials", { client: redis, now: NOW, ttlSeconds: 60 })
    expect(serverB).toEqual({ status: "held", reason: "claimed" })
    // The run lock was given back, so the next minute is free.
    expect(redis.store.has(lockKey("billing-expire-trials"))).toBe(false)
    expect(redis.store.has(claimKey("billing-expire-trials", NOW))).toBe(true)

    const nextMinute = await acquireTaskLock("billing-expire-trials", {
      client: redis,
      now: new Date(NOW.getTime() + 60_000),
      ttlSeconds: 60,
    })
    expect(nextMinute.status).toBe("acquired")
    if (nextMinute.status === "acquired") await nextMinute.release()
  })

  it("claim keys are minute-precise and UTC so every server agrees", () => {
    expect(claimKey("x", new Date("2026-09-18T10:15:42.123Z"))).toBe("scheduler:claim:x:202609181015")
  })

  it("fails open, quickly, when Redis never answers", async () => {
    const started = Date.now()
    const outcome = await acquireTaskLock("launch-scheduled-campaigns", {
      client: new DeadRedis(),
      timeoutMs: 50,
    })
    expect(outcome.status).toBe("unavailable")
    expect(Date.now() - started).toBeLessThan(1000)
    if (outcome.status === "unavailable") await outcome.release()
  })

  it("fails open when the client throws", async () => {
    const throwing: LockClient = {
      set: async () => {
        throw new Error("ECONNREFUSED")
      },
      eval: async () => {
        throw new Error("ECONNREFUSED")
      },
    }
    const outcome = await acquireTaskLock("x", { client: throwing })
    expect(outcome.status).toBe("unavailable")
  })
})

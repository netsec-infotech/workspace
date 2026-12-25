import { prisma } from "@/lib/db"
import { tasks } from "./tasks"
import { acquireTaskLock, type LockClient } from "./lock"

/**
 * Scheduler core — the cron matcher and the one-minute tick, with no
 * side effects at import time.
 *
 * Two entrypoints consume this:
 *  - src/scheduler/index.ts   long-running daemon (`npm run scheduler`)
 *  - src/scheduler/run-once.ts single tick then exit (`npm run scheduler:once`,
 *    which is what the crontab line on the admin Cron page invokes)
 */

// ── Tiny 5-field cron matcher ────────────────────────────────────────────────
// Supports: "*", "*/n", numbers, comma lists and "a-b"/"a-b/n" ranges.

function fieldMatches(expr: string, value: number, min: number): boolean {
  return expr.split(",").some((part) => {
    const p = part.trim()
    if (p === "*") return true

    const step = p.match(/^\*\/(\d+)$/)
    if (step) {
      const n = Number(step[1])
      return n > 0 && (value - min) % n === 0
    }

    const range = p.match(/^(\d+)-(\d+)(?:\/(\d+))?$/)
    if (range) {
      const lo = Number(range[1])
      const hi = Number(range[2])
      const n = Number(range[3] ?? 1)
      return n > 0 && value >= lo && value <= hi && (value - lo) % n === 0
    }

    return Number(p) === value
  })
}

export function cronMatches(cron: string, date: Date): boolean {
  const parts = cron.trim().split(/\s+/)
  if (parts.length !== 5) {
    console.warn(`[scheduler] invalid cron expression "${cron}" — expected 5 fields`)
    return false
  }
  const [minute, hour, dayOfMonth, month, dayOfWeek] = parts
  return (
    fieldMatches(minute, date.getMinutes(), 0) &&
    fieldMatches(hour, date.getHours(), 0) &&
    fieldMatches(dayOfMonth, date.getDate(), 1) &&
    fieldMatches(month, date.getMonth() + 1, 1) &&
    fieldMatches(dayOfWeek, date.getDay(), 0)
  )
}

// ── Tick ─────────────────────────────────────────────────────────────────────

/**
 * Names of tasks still running from an earlier tick in THIS process. The
 * cross-process / cross-server guard (Laravel's withoutOverlapping +
 * onOneServer) is the Redis lock in ./lock.ts; this set stays as the fallback
 * for when Redis is unreachable.
 */
const running = new Set<string>()

/** SystemSetting row `cron.last_run` — read by /api/admin/cron/heartbeat. */
export async function writeHeartbeat(): Promise<void> {
  const value = new Date().toISOString()
  await prisma.systemSetting.upsert({
    where: { key: "cron.last_run" },
    create: { key: "cron.last_run", value, group: "system" },
    update: { value },
  })
}

export interface TickOptions {
  /**
   * Await every task before resolving. The one-shot entrypoint needs this so
   * the process does not exit mid-task; the daemon leaves it false so a slow
   * task never delays the next minute.
   */
  wait?: boolean
  /** Override "now" — used by tests. */
  now?: Date
  /** Override the Redis client used for the overlap lock — used by tests. */
  lockClient?: LockClient
}

/** Run one scheduler minute: heartbeat, then every task whose cron matches. */
export async function tick(options: TickOptions = {}): Promise<string[]> {
  const now = options.now ?? new Date()

  try {
    await writeHeartbeat()
  } catch (err) {
    console.error("[scheduler] heartbeat write failed:", err)
  }

  const started: string[] = []
  const pending: Promise<void>[] = []

  for (const task of tasks) {
    if (!cronMatches(task.cron, now)) continue
    if (running.has(task.name)) {
      console.warn(`[scheduler] ${task.name} is still running — skipping this tick`)
      continue
    }
    running.add(task.name)

    const p = (async () => {
      // Minute claim keyed on the scheduled minute, so a second server ticking
      // the same minute skips even if the first one already finished.
      const lock = await acquireTaskLock(task.name, {
        ttlSeconds: task.lockTtlSeconds,
        now,
        client: options.lockClient,
      })
      if (lock.status === "held") {
        console.warn(
          lock.reason === "running"
            ? `[scheduler] ${task.name} is still running in another process — skipping this tick`
            : `[scheduler] ${task.name} already ran this minute on another server — skipping`
        )
        return
      }
      if (lock.status === "unavailable") {
        console.warn(`[scheduler] redis lock unavailable — running ${task.name} unguarded`)
      }
      console.info(`[scheduler] running ${task.name}`)
      try {
        await task.run()
      } catch (err) {
        console.error(`[scheduler] task ${task.name} failed:`, err)
      } finally {
        await lock.release()
      }
    })()
      .catch((err) => console.error(`[scheduler] task ${task.name} failed:`, err))
      .finally(() => running.delete(task.name))
    started.push(task.name)
    pending.push(p)
  }

  if (options.wait) await Promise.all(pending)
  return started
}

/** Tasks whose cron expression matches the given moment (no side effects). */
export function dueTasks(now: Date): string[] {
  return tasks.filter((t) => cronMatches(t.cron, now)).map((t) => t.name)
}

import "@/lib/load-env"

import { prisma } from "@/lib/db"
import { getRedis } from "@/lib/redis"
import { tick } from "./runner"

/**
 * One-shot scheduler entrypoint — run once a minute from crontab:
 *
 *   * * * * * cd /path/to/app && node scripts/scheduler >> /dev/null 2>&1
 *
 * Each invocation writes the `cron.last_run` heartbeat, runs every task whose
 * cron expression matches the current minute, waits for them, then exits. This
 * is the deployment the admin Cron setup page documents; `npm run scheduler` runs
 * the same tick as a long-lived daemon instead.
 *
 * Overlap between two cron-started processes (a task still running when the
 * next minute fires) and between servers is prevented by the Redis lock in
 * ./lock.ts — Laravel's withoutOverlapping()/onOneServer().
 */
async function main(): Promise<void> {
  const started = await tick({ wait: true })
  if (started.length) {
    console.info(`[scheduler] completed ${started.length} task(s): ${started.join(", ")}`)
  }
}

main()
  .catch((err) => {
    console.error("[scheduler] tick failed:", err)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect().catch(() => {})
    // The overlap lock (and any queue dispatch) opened Redis connections that
    // would keep the event loop alive — and with Redis down ioredis retries
    // forever. A cron-started process must always exit, so close and leave.
    try {
      getRedis().disconnect()
    } catch {
      // never connected
    }
    process.exit(process.exitCode ?? 0)
  })

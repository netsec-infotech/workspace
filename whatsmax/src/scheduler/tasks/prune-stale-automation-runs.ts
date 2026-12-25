import { prisma } from "@/lib/db"
import type { ScheduledTask } from "./index"

/**
 * Cancel automation runs parked on an "Ask question" node whose contact never
 * replied, so abandoned conversations do not accumulate as "waiting" forever —
 * the port of `automation:prune-stale-runs` (PruneStaleAutomationRunsCommand),
 * scheduled `->daily()` in routes/console.php (= 00:00).
 *
 * Plain wait/delay runs are also `waiting` but carry no `_awaiting_reply` flag
 * and are left alone: their wake-up job is still queued.
 */
export const STALE_RUN_DAYS = 30

export async function pruneStaleAutomationRuns(days: number = STALE_RUN_DAYS): Promise<number> {
  const window = Math.max(1, Math.floor(days))
  const cutoff = new Date(Date.now() - window * 86_400_000)
  let cancelled = 0
  let cursor = 0

  for (;;) {
    const runs = await prisma.automationRun.findMany({
      where: { status: "waiting", updated_at: { lt: cutoff }, id: { gt: cursor } },
      orderBy: { id: "asc" },
      take: 200,
      select: { id: true, context: true },
    })
    if (runs.length === 0) break
    cursor = runs[runs.length - 1].id

    for (const run of runs) {
      const context = (run.context ?? {}) as Record<string, unknown>
      if (!context._awaiting_reply) continue

      // Conditional update: a reply that lands right now claims the run first.
      const res = await prisma.automationRun.updateMany({
        where: { id: run.id, status: "waiting" },
        data: {
          status: "cancelled",
          error: `No reply within ${window} days.`,
          completed_at: new Date(),
        },
      })
      cancelled += res.count
    }
  }
  return cancelled
}

export const pruneStaleAutomationRunsTask: ScheduledTask = {
  name: "automation-prune-stale-runs",
  cron: "0 0 * * *",
  async run() {
    const cancelled = await pruneStaleAutomationRuns()
    if (cancelled > 0) {
      console.info(`[scheduler] automation-prune-stale-runs: cancelled ${cancelled} stale run(s)`)
    }
  },
}

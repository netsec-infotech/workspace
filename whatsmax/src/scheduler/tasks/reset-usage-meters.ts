import { prisma } from "@/lib/db"
import type { ScheduledTask } from "./index"

/**
 * Prune usage meters older than 2 months (current month is always kept) —
 * routes/console.php "reset-usage-meters", monthly on the 1st at 00:05.
 */
export const resetUsageMeters: ScheduledTask = {
  name: "reset-usage-meters",
  cron: "5 0 1 * *",
  async run() {
    const now = new Date()
    const months = now.getUTCFullYear() * 12 + now.getUTCMonth() - 2
    const cutoff = Math.floor(months / 12) * 100 + ((months % 12) + 1) // YYYYMM
    const result = await prisma.usageMeter.deleteMany({
      where: { period: { lt: cutoff } },
    })
    if (result.count > 0) {
      console.info(`[scheduler] reset-usage-meters: pruned ${result.count} meters (period < ${cutoff})`)
    }
  },
}

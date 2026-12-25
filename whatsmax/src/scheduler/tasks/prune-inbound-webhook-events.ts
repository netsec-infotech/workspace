import { prisma } from "@/lib/db"
import type { ScheduledTask } from "./index"

/**
 * Prune inbound webhook idempotency records older than 30 days —
 * routes/console.php "prune-inbound-webhook-events", weekly
 * (Laravel Schedule::weekly() = Sunday 00:00).
 *
 * The automation webhook delivery log rides along on the same cutoff: it is
 * the diagnostic companion to those idempotency rows, and keeping it beyond
 * the window they cover would only grow the table.
 */
export const pruneInboundWebhookEvents: ScheduledTask = {
  name: "prune-inbound-webhook-events",
  cron: "0 0 * * 0",
  async run() {
    const cutoff = new Date(Date.now() - 30 * 86_400_000)
    const result = await prisma.inboundWebhookEvent.deleteMany({
      where: { received_at: { lt: cutoff } },
    })
    if (result.count > 0) {
      console.info(`[scheduler] prune-inbound-webhook-events: removed ${result.count} events`)
    }

    const deliveries = await prisma.automationWebhookDelivery.deleteMany({
      where: { created_at: { lt: cutoff } },
    })
    if (deliveries.count > 0) {
      console.info(
        `[scheduler] prune-inbound-webhook-events: removed ${deliveries.count} automation webhook deliveries`
      )
    }
  },
}

import { prisma } from "@/lib/db"
import type { ScheduledTask } from "./index"
import { getGateway } from "@/modules/billing/registry"

/**
 * Reconcile active subscriptions with their payment gateways — the port of
 * billing:sync (hourly). For each non-cancelled subscription that has a gateway id,
 * call gateway.sync() to pull the current status/dates from the provider so local
 * state does not drift.
 */
export const billingSync: ScheduledTask = {
  name: "billing-sync",
  cron: "0 * * * *",
  async run() {
    let updated = 0
    let errors = 0

    // Chunk through candidates by id to avoid loading everything at once.
    let cursor = 0
    const pageSize = 50
    for (;;) {
      const subscriptions = await prisma.subscription.findMany({
        where: {
          status: { notIn: ["canceled"] },
          gateway_subscription_id: { not: null },
          id: { gt: cursor },
        },
        orderBy: { id: "asc" },
        take: pageSize,
      })
      if (subscriptions.length === 0) break
      cursor = subscriptions[subscriptions.length - 1].id

      for (const sub of subscriptions) {
        try {
          if (!sub.gateway || !sub.gateway_subscription_id) continue
          const gateway = await getGateway(sub.gateway)
          if (!gateway) continue

          const previousStatus = sub.status
          const changed = await gateway.sync(sub)
          const after = await prisma.subscription.findUnique({ where: { id: sub.id } })
          if (changed || (after && after.status !== previousStatus)) {
            updated++
          }
        } catch (e) {
          errors++
          console.error(`[scheduler] billing-sync sub #${sub.id} error:`, (e as Error).message)
        }
      }

      if (subscriptions.length < pageSize) break
    }

    if (updated > 0 || errors > 0) {
      console.info(`[scheduler] billing-sync: ${updated} updated, ${errors} errors`)
    }
  },
}

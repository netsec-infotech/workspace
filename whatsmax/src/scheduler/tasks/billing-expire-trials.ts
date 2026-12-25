import { prisma } from "@/lib/db"
import type { ScheduledTask } from "./index"
import { getGateway } from "@/modules/billing/registry"
import { dispatchSubscriptionEvent } from "@/modules/billing/shared"
import type { GatewayKey } from "@/modules/billing/types"

/**
 * Expire trialing subscriptions whose trial period ended without converting to paid
 * — the port of billing:expire-trials (hourly).
 *
 * Each candidate is first reconciled with its gateway (sync): a trial that has
 * already converted to paid (status now 'active', or trial extended) must NOT be
 * cancelled here, otherwise a delayed/missed conversion webhook would revoke access
 * from a paying customer.
 */
export const billingExpireTrials: ScheduledTask = {
  name: "billing-expire-trials",
  cron: "0 * * * *",
  async run() {
    const now = new Date()
    const candidates = await prisma.subscription.findMany({
      where: {
        status: "trialing",
        trial_ends_at: { not: null, lt: now },
      },
    })

    let count = 0
    for (const candidate of candidates) {
      try {
        let subscription = candidate

        // Reconcile with the gateway first.
        if (subscription.gateway && subscription.gateway_subscription_id) {
          const gateway = await getGateway(subscription.gateway)
          if (gateway) {
            await gateway.sync(subscription)
            const refreshed = await prisma.subscription.findUnique({
              where: { id: subscription.id },
            })
            if (refreshed) subscription = refreshed
          }
        }

        if (
          subscription.status !== "trialing" ||
          subscription.trial_ends_at === null ||
          subscription.trial_ends_at.getTime() > Date.now()
        ) {
          continue
        }

        const updated = await prisma.subscription.update({
          where: { id: subscription.id },
          data: { status: "canceled", ends_at: subscription.trial_ends_at },
        })

        await dispatchSubscriptionEvent(
          "subscription.expired",
          (updated.gateway ?? "stripe") as GatewayKey,
          updated
        )
        count++
      } catch (e) {
        console.error(`[scheduler] billing-expire-trials sub #${candidate.id} error:`, (e as Error).message)
      }
    }

    if (count > 0) {
      console.info(`[scheduler] billing-expire-trials: expired ${count} trial subscription(s)`)
    }
  },
}

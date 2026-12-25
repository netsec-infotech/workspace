import type { Subscription } from "@prisma/client"
import { prisma } from "@/lib/db"
import type { ScheduledTask } from "./index"
import { TapGateway } from "@/modules/billing/gateways/tap"
import { PaymobGateway } from "@/modules/billing/gateways/paymob"
import { MyFatoorahGateway } from "@/modules/billing/gateways/myfatoorah"

/**
 * Charge merchant-initiated recurring subscriptions due for renewal — the port of
 * billing:charge-recurring{,-paymob,-myfatoorah} (hourly).
 *
 * Tap, Paymob and MyFatoorah have no hosted auto-renewing subscription product, so
 * renewals are merchant-initiated: find active subscriptions on those gateways whose
 * renews_at has passed and charge the saved card off-session via chargeRecurring().
 * Gateways with native webhook-driven renewals are untouched.
 */

type RecurringGateway = {
  isConfigured(): boolean
  chargeRecurring(sub: Subscription): Promise<{ ok: boolean; error?: string | null }>
}

async function chargeDueForGateway(gatewayKey: string, gateway: RecurringGateway): Promise<void> {
  if (!gateway.isConfigured()) return

  const now = new Date()
  const due = await prisma.subscription.findMany({
    where: {
      gateway: gatewayKey,
      status: "active",
      renews_at: { not: null, lte: now },
      OR: [{ ends_at: null }, { ends_at: { gt: now } }],
    },
  })
  if (due.length === 0) return

  let charged = 0
  let failed = 0
  for (const sub of due) {
    try {
      const result = await gateway.chargeRecurring(sub)
      if (result.ok) charged++
      else {
        failed++
        console.warn(`[scheduler] billing-charge-recurring sub #${sub.id}: ${result.error ?? "unknown error"}`)
      }
    } catch (e) {
      failed++
      console.error(`[scheduler] billing-charge-recurring sub #${sub.id} error:`, (e as Error).message)
    }
  }
  console.info(
    `[scheduler] billing-charge-recurring (${gatewayKey}): ${due.length} due, ${charged} charged, ${failed} failed`
  )
}

export const billingChargeRecurring: ScheduledTask = {
  name: "billing-charge-recurring",
  cron: "0 * * * *",
  async run() {
    const [tap, paymob, myfatoorah] = await Promise.all([
      TapGateway.create(),
      PaymobGateway.create(),
      MyFatoorahGateway.create(),
    ])
    await chargeDueForGateway("tap", tap)
    await chargeDueForGateway("paymob", paymob)
    await chargeDueForGateway("myfatoorah", myfatoorah)
  },
}

import type { PaymentTransaction, Plan, Subscription, User } from "@prisma/client"
import { prisma } from "@/lib/db"
import type { BillingCycle, BillingGateway, CheckoutResult, OpResult } from "../types"
import {
  loadGatewayCredentials,
  SUCCESS_URL,
  CANCEL_URL,
  webhookUrl,
  type GatewayCredentials,
} from "../config"
import {
  dispatchSubscriptionEvent,
  isNewEvent,
  markTransactionRefunded,
  priceCentsForCycle,
  recordBillingEvent,
  recordTransaction,
  releaseEvent,
  upsertSubscription,
} from "../shared"

/**
 * Mollie (Europe) — recurring billing via the Customers + Subscriptions API.
 *
 * Flow:
 *   1. Create a Mollie Customer for the user.
 *   2. Create a "first" payment (sequenceType=first) linked to that customer — this
 *      returns a hosted checkout page (_links.checkout.href) and establishes a
 *      reusable mandate once paid.
 *   3. On the first payment's webhook (status=paid) we create a Subscription on the
 *      customer. Mollie then charges each interval automatically and calls the same
 *      webhook URL for every recurring payment.
 *
 * Webhook security: Mollie posts only an opaque, unguessable resource id; the
 * documented model is to re-fetch that resource from the API over TLS (we never
 * trust the POST body). No shared signature is used.
 *
 * Port of app/Services/Billing/MollieGateway.php.
 */
const MOLLIE_BASE = "https://api.mollie.com/v2"

export class MollieGateway implements BillingGateway {
  readonly key = "mollie" as const
  private apiKey: string

  constructor(creds: GatewayCredentials | null) {
    this.apiKey = creds?.creds.secret_key ?? creds?.creds.api_key ?? ""
  }

  static async create(): Promise<MollieGateway> {
    return new MollieGateway(await loadGatewayCredentials("mollie"))
  }

  name(): string {
    return "Mollie"
  }

  isConfigured(): boolean {
    return this.apiKey !== ""
  }

  private headers(): Record<string, string> {
    return { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" }
  }

  private money(cents: number, currency: string): { currency: string; value: string } {
    return { currency: currency.toUpperCase(), value: (cents / 100).toFixed(2) }
  }

  private interval(cycle: BillingCycle): string {
    return cycle === "year" ? "12 months" : "1 month"
  }

  async createCheckout(user: User, plan: Plan, cycle: BillingCycle): Promise<CheckoutResult> {
    if (!this.isConfigured()) return { error: "Mollie is not configured." }
    const priceCents = priceCentsForCycle(plan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { error: "Plan has no price for this billing cycle." }
    }
    const currency = (plan.currency_code || "EUR").toUpperCase()

    try {
      // 1) Create a Mollie customer.
      const custRes = await fetch(`${MOLLIE_BASE}/customers`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({
          name: user.name ?? `User ${user.id}`,
          email: user.email ?? `user${user.id}@placeholder.invalid`,
          metadata: { user_id: String(user.id) },
        }),
      })
      const cust = (await custRes.json().catch(() => ({}))) as { id?: string; detail?: string }
      if (!custRes.ok || !cust.id) {
        return { error: cust.detail ?? "Mollie customer creation failed." }
      }

      // 2) Create the first (mandate-establishing) payment as a hosted checkout.
      const payRes = await fetch(`${MOLLIE_BASE}/payments`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({
          amount: this.money(priceCents, currency),
          customerId: cust.id,
          sequenceType: "first",
          description: `${plan.name} (${cycle})`,
          redirectUrl: SUCCESS_URL,
          cancelUrl: CANCEL_URL,
          webhookUrl: webhookUrl("mollie"),
          metadata: {
            user_id: String(user.id),
            plan_id: String(plan.id),
            billing_cycle: cycle,
            customer_id: cust.id,
            amount_cents: String(priceCents),
            currency,
          },
        }),
      })
      const pay = (await payRes.json().catch(() => ({}))) as {
        detail?: string
        _links?: { checkout?: { href?: string } }
      }
      if (!payRes.ok) return { error: pay.detail ?? "Mollie checkout creation failed." }
      const url = pay._links?.checkout?.href
      if (!url) return { error: "No checkout URL in Mollie response." }
      return { url }
    } catch (e) {
      return { error: (e as Error).message }
    }
  }

  async handleWebhook(req: Request): Promise<Response> {
    // Mollie posts only the resource id; we re-fetch it from the API to verify.
    let paymentId = ""
    try {
      const contentType = req.headers.get("content-type") ?? ""
      if (contentType.includes("application/json")) {
        const body = (await req.json().catch(() => ({}))) as { id?: string }
        paymentId = body.id ?? ""
      } else {
        const text = await req.text()
        const params = new URLSearchParams(text)
        paymentId = params.get("id") ?? ""
      }
    } catch {
      paymentId = ""
    }

    if (!paymentId || !paymentId.startsWith("tr_")) {
      return new Response("OK", { status: 200 })
    }
    if (!(await isNewEvent("mollie", paymentId))) {
      return new Response("OK", { status: 200 })
    }

    try {
      const res = await fetch(`${MOLLIE_BASE}/payments/${paymentId}`, { headers: this.headers() })
      if (!res.ok) {
        await releaseEvent("mollie", paymentId)
        return new Response("OK", { status: 200 })
      }
      const payment = (await res.json()) as Record<string, unknown>
      await recordBillingEvent({
        gateway: "mollie",
        eventId: paymentId,
        eventType: String(payment.status ?? "payment"),
        payload: payment,
      })

      const sequenceType = String(payment.sequenceType ?? "")
      const subscriptionId = payment.subscriptionId as string | undefined
      if (subscriptionId) {
        await this.handleRecurringPayment(payment)
      } else if (sequenceType === "first") {
        await this.handleFirstPayment(payment)
      }
    } catch (e) {
      await releaseEvent("mollie", paymentId)
      console.error("[mollie-webhook] handler failed:", (e as Error).message)
      return new Response("Handler error", { status: 500 })
    }

    return new Response("OK", { status: 200 })
  }

  private async handleFirstPayment(payment: Record<string, unknown>): Promise<void> {
    if (String(payment.status ?? "") !== "paid") return

    const meta = (payment.metadata ?? {}) as Record<string, string>
    const userId = Number(meta.user_id ?? 0)
    const planId = Number(meta.plan_id ?? 0)
    const cycle = (meta.billing_cycle as BillingCycle) ?? "month"
    const customerId = meta.customer_id ?? String(payment.customerId ?? "")
    const amountObj = payment.amount as { value?: string; currency?: string } | undefined
    const amountCents = Math.round(parseFloat(amountObj?.value ?? "0") * 100)
    const currency = (amountObj?.currency ?? "EUR").toUpperCase()
    if (!userId || !planId || !customerId) return

    // Create the recurring subscription on the customer. Start one interval out so
    // the first charge we already collected is not immediately duplicated.
    const startDate = cycle === "year" ? addMonths(new Date(), 12) : addMonths(new Date(), 1)

    const subRes = await fetch(`${MOLLIE_BASE}/customers/${customerId}/subscriptions`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        amount: this.money(amountCents, currency),
        interval: this.interval(cycle),
        startDate: startDate.toISOString().slice(0, 10),
        description: `Subscription plan ${planId} (${cycle}) user ${userId}`,
        webhookUrl: webhookUrl("mollie"),
        metadata: { user_id: String(userId), plan_id: String(planId), billing_cycle: cycle },
      }),
    })
    if (!subRes.ok) {
      console.error("[mollie] create subscription failed:", await subRes.json().catch(() => ({})))
      return
    }
    const mollieSub = (await subRes.json()) as { id?: string }
    const mollieSubId = mollieSub.id
    if (!mollieSubId) return

    const { subscription, created } = await upsertSubscription({
      gateway: "mollie",
      gatewaySubscriptionId: mollieSubId,
      userId,
      planId,
      billingCycle: cycle,
      status: "active",
      startsAt: new Date(),
      endsAt: null,
      renewsAt: startDate,
      metadata: { customer_id: customerId, subscription_id: mollieSubId, currency },
    })

    const paymentId = String(payment.id ?? "")
    if (paymentId) {
      await recordTransaction({
        gateway: "mollie",
        gatewayTransactionId: paymentId,
        userId,
        subscriptionId: subscription.id,
        amountCents,
        currencyCode: currency,
        status: "paid",
        payload: payment,
      })
    }

    if (created) await dispatchSubscriptionEvent("subscription.started", "mollie", subscription)
  }

  private async handleRecurringPayment(payment: Record<string, unknown>): Promise<void> {
    const mollieSubId = String(payment.subscriptionId ?? "")
    const status = String(payment.status ?? "")

    const subscription = await prisma.subscription.findFirst({
      where: { gateway: "mollie", gateway_subscription_id: mollieSubId },
    })
    if (!subscription) return

    if (["failed", "expired", "canceled"].includes(status)) {
      await prisma.subscription.update({ where: { id: subscription.id }, data: { status: "past_due" } })
      return
    }
    if (status !== "paid") return

    const paymentId = String(payment.id ?? "")
    const amountObj = payment.amount as { value?: string; currency?: string } | undefined
    const amountCents = Math.round(parseFloat(amountObj?.value ?? "0") * 100)
    const currency = (amountObj?.currency ?? "EUR").toUpperCase()

    const { created } = await recordTransaction({
      gateway: "mollie",
      gatewayTransactionId: paymentId,
      userId: subscription.user_id,
      subscriptionId: subscription.id,
      amountCents,
      currencyCode: currency,
      status: "paid",
      payload: payment,
    })
    if (!created) return

    const renewsAt =
      subscription.billing_cycle === "year" ? addMonths(new Date(), 12) : addMonths(new Date(), 1)
    const updated = await prisma.subscription.update({
      where: { id: subscription.id },
      data: { status: "active", renews_at: renewsAt },
    })
    await dispatchSubscriptionEvent("subscription.renewed", "mollie", updated, {
      amount_cents: amountCents,
      currency,
    })
  }

  async cancel(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "mollie" || !this.isConfigured()) return false
    const meta = (subscription.gateway_metadata ?? {}) as Record<string, string>
    const customerId = meta.customer_id
    if (!customerId) {
      await prisma.subscription.update({
        where: { id: subscription.id },
        data: { status: "canceled", ends_at: new Date() },
      })
      return true
    }
    const res = await fetch(
      `${MOLLIE_BASE}/customers/${customerId}/subscriptions/${subscription.gateway_subscription_id}`,
      { method: "DELETE", headers: this.headers() }
    )
    if (res.ok) {
      const updated = await prisma.subscription.update({
        where: { id: subscription.id },
        data: { status: "canceled", ends_at: new Date() },
      })
      await dispatchSubscriptionEvent("subscription.cancelled", "mollie", updated)
      return true
    }
    console.error("[mollie] cancel failed:", await res.json().catch(() => ({})))
    return false
  }

  async sync(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "mollie" || !this.isConfigured()) return false
    const meta = (subscription.gateway_metadata ?? {}) as Record<string, string>
    const customerId = meta.customer_id
    if (!customerId) return false
    const res = await fetch(
      `${MOLLIE_BASE}/customers/${customerId}/subscriptions/${subscription.gateway_subscription_id}`,
      { headers: this.headers() }
    )
    if (!res.ok) return false
    const json = (await res.json()) as { status?: string }
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: { status: mapMollieStatus(json.status ?? "") },
    })
    return true
  }

  async changePlan(subscription: Subscription, newPlan: Plan, cycle: BillingCycle): Promise<OpResult> {
    if (subscription.gateway !== "mollie" || !this.isConfigured()) {
      return { ok: false, error: "Mollie is not configured." }
    }
    const meta = (subscription.gateway_metadata ?? {}) as Record<string, string>
    const customerId = meta.customer_id
    if (!customerId) return { ok: false, error: "Missing Mollie customer id for this subscription." }

    const priceCents = priceCentsForCycle(newPlan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { ok: false, error: "New plan has no price for this billing cycle." }
    }
    const currency = (newPlan.currency_code || meta.currency || "EUR").toUpperCase()

    const res = await fetch(
      `${MOLLIE_BASE}/customers/${customerId}/subscriptions/${subscription.gateway_subscription_id}`,
      {
        method: "PATCH",
        headers: this.headers(),
        body: JSON.stringify({
          amount: this.money(priceCents, currency),
          interval: this.interval(cycle),
          description: `Subscription plan ${newPlan.id} (${cycle}) user ${subscription.user_id}`,
        }),
      }
    )
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { detail?: string }
      return { ok: false, error: json.detail ?? "Mollie plan change failed." }
    }
    const updated = await prisma.subscription.update({
      where: { id: subscription.id },
      data: { plan_id: newPlan.id, billing_cycle: cycle },
    })
    await dispatchSubscriptionEvent("plan.changed", "mollie", updated, {
      old_plan_id: subscription.plan_id,
      new_plan_id: newPlan.id,
    })
    return { ok: true, error: null }
  }

  async refund(transaction: PaymentTransaction, amountCents?: number | null): Promise<OpResult> {
    if (!this.isConfigured()) return { ok: false, error: "Mollie is not configured." }
    const paymentId = transaction.gateway_transaction_id
    if (!paymentId) return { ok: false, error: "No gateway transaction ID for refund." }

    const cents = amountCents ?? transaction.amount_cents
    const res = await fetch(`${MOLLIE_BASE}/payments/${paymentId}/refunds`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ amount: this.money(cents, transaction.currency_code ?? "EUR") }),
    })
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { detail?: string }
      console.error("[mollie] refund failed:", json)
      return { ok: false, error: json.detail ?? "Mollie refund failed." }
    }
    await markTransactionRefunded(transaction.id, cents)
    return { ok: true, error: null }
  }

  async fulfillCheckoutSession(): Promise<OpResult> {
    return { ok: false, error: "Mollie fulfilment is handled via webhook." }
  }
}

function mapMollieStatus(status: string): string {
  switch (status.toLowerCase()) {
    case "active":
      return "active"
    case "pending":
      return "incomplete"
    case "suspended":
      return "past_due"
    case "canceled":
    case "completed":
      return "canceled"
    default:
      return "incomplete"
  }
}

/** Add N calendar months, mirroring Carbon's addMonth/addYear. */
function addMonths(date: Date, months: number): Date {
  const d = new Date(date)
  d.setMonth(d.getMonth() + months)
  return d
}

import type { PaymentTransaction, Plan, Subscription, User } from "@prisma/client"
import { prisma } from "@/lib/db"
import type { BillingCycle, BillingGateway, CheckoutResult, OpResult } from "../types"
import {
  loadGatewayCredentials,
  SUCCESS_URL,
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
import { verifyPaddleSignature } from "../signatures"

type Json = Record<string, unknown>
const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {})

/** PaddleGateway::mapStatus — Paddle subscription statuses → the app's vocabulary. */
export function mapPaddleStatus(paddleStatus: string): string {
  const s = (paddleStatus || "").toLowerCase()
  switch (s) {
    case "active":
      return "active"
    case "trialing":
      return "trialing"
    case "past_due":
    case "paused":
      return "past_due"
    case "canceled":
    case "cancelled":
      return "canceled"
    default:
      return s
  }
}

/**
 * Paddle Billing gateway — port of PaddleGateway. createCheckout creates a
 * Transaction from the plan's catalog price id (+ custom_data carrying the
 * user/plan) and returns the hosted checkout URL. The webhook verifies
 * `Paddle-Signature` (ts;h1 HMAC-SHA256 over `${ts}:${body}`), dedupes on the
 * notification id, and handles subscription.created/activated/updated/canceled
 * + transaction.completed (renewals flagged by origin=subscription_recurring).
 */
export class PaddleGateway implements BillingGateway {
  readonly key = "paddle" as const
  private apiKey: string
  private webhookSecret: string
  private sandbox: boolean

  constructor(creds: GatewayCredentials | null) {
    this.apiKey = creds?.creds.api_key ?? creds?.creds.secret_key ?? ""
    this.webhookSecret = creds?.creds.webhook_secret ?? ""
    this.sandbox = creds?.testMode ?? true
  }

  static async create(): Promise<PaddleGateway> {
    return new PaddleGateway(await loadGatewayCredentials("paddle"))
  }

  name(): string {
    return "Paddle"
  }

  isConfigured(): boolean {
    return this.apiKey !== ""
  }

  private baseUrl(): string {
    return this.sandbox ? "https://sandbox-api.paddle.com" : "https://api.paddle.com"
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    }
  }

  async createCheckout(user: User, plan: Plan, cycle: BillingCycle): Promise<CheckoutResult> {
    if (!this.isConfigured()) return { error: "Paddle is not configured." }
    const priceCents = priceCentsForCycle(plan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { error: "Plan has no price for this billing cycle." }
    }

    // Paddle Billing requires a catalog price_id to create a recurring subscription;
    // inline ad-hoc prices are not accepted by the /transactions endpoint.
    const priceId = cycle === "year" ? plan.paddle_yearly_id : plan.paddle_monthly_id
    if (!priceId) {
      return { error: `This plan has no Paddle price configured for the '${cycle}' billing cycle.` }
    }

    try {
      const res = await fetch(`${this.baseUrl()}/transactions`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({
          items: [{ price_id: priceId, quantity: 1 }],
          customer: { email: user.email },
          custom_data: { user_id: String(user.id), plan_id: String(plan.id), billing_cycle: cycle },
          checkout: { url: SUCCESS_URL },
        }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        data?: { id?: string; checkout?: { url?: string } }
        error?: { detail?: string }
      }
      if (!res.ok) {
        console.error("[paddle] create transaction failed:", json)
        return { error: json.error?.detail ?? "Paddle request failed." }
      }
      const url = json.data?.checkout?.url
      if (!url) return { error: "No checkout URL in Paddle response." }
      return { url }
    } catch (e) {
      return { error: (e as Error).message }
    }
  }

  async handleWebhook(req: Request): Promise<Response> {
    const payload = await req.text()
    let data: Json = {}
    try {
      data = obj(JSON.parse(payload || "{}"))
    } catch {
      data = {}
    }
    const eventType = String(data.event_type ?? "")
    // Laravel: notification_id ?? id (Paddle also sends event_id).
    const eventId = String(data.notification_id ?? data.event_id ?? data.id ?? "")

    if (this.webhookSecret) {
      if (!verifyPaddleSignature(payload, req.headers.get("paddle-signature"), this.webhookSecret)) {
        console.warn("[paddle-webhook] signature invalid")
        return new Response("Invalid signature", { status: 400 })
      }
    } else if (process.env.NODE_ENV === "production") {
      console.warn("[paddle-webhook] webhook secret not configured in production")
      return new Response("Webhook secret not configured", { status: 401 })
    }

    if (eventId && !(await isNewEvent("paddle", eventId))) {
      return new Response("OK", { status: 200 })
    }
    await recordBillingEvent({ gateway: "paddle", eventId, eventType: eventType || "unknown", payload: data })

    try {
      const resource = obj(data.data)
      switch (eventType) {
        case "subscription.created":
        case "subscription.activated":
          await this.handleSubscriptionActivated(resource)
          break
        case "subscription.updated":
          await this.handleSubscriptionUpdated(resource)
          break
        case "subscription.canceled":
          await this.handleSubscriptionCanceled(resource)
          break
        case "transaction.completed":
          await this.handleTransactionCompleted(resource)
          break
        default:
          break
      }
    } catch (e) {
      console.error("[paddle-webhook] handler failed:", eventType, (e as Error).message)
      if (eventId) await releaseEvent("paddle", eventId)
      return new Response("Handler error", { status: 500 })
    }
    return new Response("OK", { status: 200 })
  }

  private parseCustom(resource: Json): { userId: number; planId: number; cycle: BillingCycle } {
    const custom = obj(resource.custom_data)
    return {
      userId: Number(custom.user_id ?? 0),
      planId: Number(custom.plan_id ?? 0),
      cycle: custom.billing_cycle === "year" ? "year" : "month",
    }
  }

  /** subscription.created / subscription.activated */
  private async handleSubscriptionActivated(resource: Json): Promise<void> {
    const { userId, planId, cycle } = this.parseCustom(resource)
    const subId = String(resource.id ?? "")
    if (!userId || !planId || !subId) return

    const nextBilled = typeof resource.next_billed_at === "string" ? resource.next_billed_at : null
    const { subscription, created } = await upsertSubscription({
      gateway: "paddle",
      gatewaySubscriptionId: subId,
      userId,
      planId,
      billingCycle: cycle,
      // Honour the real Paddle status (e.g. trialing) instead of hard-coding active.
      status: mapPaddleStatus(String(resource.status ?? "active")),
      startsAt: new Date(),
      endsAt: null,
      renewsAt: nextBilled ? new Date(nextBilled) : null,
    })
    if (created) await dispatchSubscriptionEvent("subscription.started", "paddle", subscription)
  }

  /** Keep local status and renewal date in sync when Paddle updates a subscription. */
  private async handleSubscriptionUpdated(resource: Json): Promise<void> {
    const subId = String(resource.id ?? "")
    if (!subId) return
    const subscription = await prisma.subscription.findFirst({
      where: { gateway: "paddle", gateway_subscription_id: subId },
    })
    if (!subscription) return

    const nextBilled = typeof resource.next_billed_at === "string" ? resource.next_billed_at : null
    const newStatus = mapPaddleStatus(String(resource.status ?? subscription.status))
    const updated = await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        status: newStatus,
        renews_at: nextBilled ? new Date(nextBilled) : subscription.renews_at,
      },
    })
    // Laravel only syncs the row; the port also tells the subscriber when the
    // update is the cancellation itself (subscription.canceled is not always sent).
    if (newStatus === "canceled" && subscription.status !== "canceled") {
      await dispatchSubscriptionEvent("subscription.cancelled", "paddle", updated)
    }
  }

  private async handleSubscriptionCanceled(resource: Json): Promise<void> {
    const subId = String(resource.id ?? "")
    if (!subId) return
    const existing = await prisma.subscription.findFirst({
      where: { gateway: "paddle", gateway_subscription_id: subId },
    })
    if (!existing) return
    const updated = await prisma.subscription.update({
      where: { id: existing.id },
      data: { status: "canceled", ends_at: new Date() },
    })
    if (existing.status !== "canceled") {
      await dispatchSubscriptionEvent("subscription.cancelled", "paddle", updated)
    }
  }

  /** PaddleGateway::handleTransactionCompleted */
  private async handleTransactionCompleted(resource: Json): Promise<void> {
    const transactionId = String(resource.id ?? "")
    if (!transactionId) return

    // Resolve subscription and user from the Paddle subscription_id.
    const paddleSubId = String(resource.subscription_id ?? "")
    const subscription = paddleSubId
      ? await prisma.subscription.findFirst({
          where: { gateway: "paddle", gateway_subscription_id: paddleSubId },
        })
      : null

    const totals = obj(obj(resource.details).totals)
    // Deliberate deviation: Laravel multiplies grand_total by 100, but Paddle
    // already reports totals in minor units ("1999" = $19.99) — use it as-is.
    const amountCents = Math.round(Number(totals.grand_total ?? totals.total ?? 0))
    const currency = String(totals.currency_code ?? resource.currency_code ?? "USD").toUpperCase()

    // Paddle marks recurring renewal charges with origin 'subscription_recurring';
    // the very first charge is 'subscription_charge' / 'web' and is covered by SubscriptionStarted.
    const isRenewal = resource.origin === "subscription_recurring"

    const { created } = await recordTransaction({
      gateway: "paddle",
      gatewayTransactionId: transactionId,
      userId: subscription?.user_id ?? null,
      subscriptionId: subscription?.id ?? null,
      amountCents,
      currencyCode: currency,
      status: "paid",
      payload: resource,
    })
    if (!created || !isRenewal || !subscription) return

    // Advance renews_at from the transaction's billing period when present.
    const nextBilled = obj(resource.billing_period).ends_at
    let renewed = subscription
    if (typeof nextBilled === "string" && nextBilled) {
      renewed = await prisma.subscription.update({
        where: { id: subscription.id },
        data: { renews_at: new Date(nextBilled) },
      })
    }
    await dispatchSubscriptionEvent("subscription.renewed", "paddle", renewed, {
      amount_cents: amountCents,
      currency,
    })
  }

  async cancel(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "paddle" || !this.isConfigured()) return false
    if (!subscription.gateway_subscription_id) return false

    // POST /subscriptions/{id}/cancel with no body (Paddle default: effective
    // from the next billing period), exactly as Laravel sends it.
    const res = await fetch(
      `${this.baseUrl()}/subscriptions/${encodeURIComponent(subscription.gateway_subscription_id)}/cancel`,
      { method: "POST", headers: this.headers(), body: "{}" }
    )
    if (res.ok) {
      const updated = await prisma.subscription.update({
        where: { id: subscription.id },
        data: { status: "canceled", ends_at: new Date() },
      })
      if (subscription.status !== "canceled") {
        await dispatchSubscriptionEvent("subscription.cancelled", "paddle", updated)
      }
      return true
    }
    console.error("[paddle] cancel failed:", subscription.id, await res.text().catch(() => ""))
    return false
  }

  async sync(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "paddle" || !this.isConfigured()) return false
    if (!subscription.gateway_subscription_id) return false
    const res = await fetch(
      `${this.baseUrl()}/subscriptions/${encodeURIComponent(subscription.gateway_subscription_id)}`,
      { headers: this.headers() }
    )
    if (!res.ok) return false
    const json = (await res.json().catch(() => ({}))) as {
      data?: { status?: string; next_billed_at?: string | null }
    }
    const data = json.data ?? {}
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        status: mapPaddleStatus(data.status ?? subscription.status),
        renews_at: data.next_billed_at ? new Date(data.next_billed_at) : subscription.renews_at,
      },
    })
    return true
  }

  /** PaddleGateway::changePlan — PATCH the subscription's price, prorated immediately. */
  async changePlan(
    subscription: Subscription,
    newPlan: Plan,
    cycle: BillingCycle
  ): Promise<OpResult> {
    if (!this.isConfigured()) return { ok: false, error: "Paddle is not configured." }
    if (!subscription.gateway_subscription_id) {
      return { ok: false, error: "Subscription has no Paddle id." }
    }
    const newPriceId = cycle === "year" ? newPlan.paddle_yearly_id : newPlan.paddle_monthly_id
    if (!newPriceId) {
      return {
        ok: false,
        error: `New plan does not have a Paddle price configured for billing cycle '${cycle}'.`,
      }
    }

    const res = await fetch(
      `${this.baseUrl()}/subscriptions/${encodeURIComponent(subscription.gateway_subscription_id)}`,
      {
        method: "PATCH",
        headers: this.headers(),
        body: JSON.stringify({
          items: [{ price_id: newPriceId, quantity: 1 }],
          proration_billing_mode: "prorated_immediately",
        }),
      }
    )
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: { detail?: string } }
      console.error("[paddle] changePlan failed:", subscription.id, json)
      return { ok: false, error: json.error?.detail ?? "Paddle plan change failed." }
    }

    const updated = await prisma.subscription.update({
      where: { id: subscription.id },
      data: { plan_id: newPlan.id, billing_cycle: cycle, status: "active" },
    })
    await dispatchSubscriptionEvent("plan.changed", "paddle", updated, {
      old_plan_id: subscription.plan_id,
      new_plan_id: newPlan.id,
    })
    return { ok: true, error: null, subscription: updated }
  }

  async fulfillCheckoutSession(): Promise<OpResult> {
    return { ok: false, error: "Paddle fulfilment is handled via webhook." }
  }

  async refund(transaction: PaymentTransaction, amountCents?: number | null): Promise<OpResult> {
    if (!this.isConfigured()) return { ok: false, error: "Paddle is not configured." }

    const transactionId = transaction.gateway_transaction_id
    if (!transactionId) return { ok: false, error: "No gateway transaction ID for refund." }

    const body: Record<string, unknown> = {
      reason: "customer_request",
      type: amountCents ? "partial" : "full",
      transaction_id: transactionId,
    }
    if (amountCents) body.amount = (amountCents / 100).toFixed(2)

    const res = await fetch(`${this.baseUrl()}/adjustments`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: { detail?: string } }
      console.error("[paddle] refund failed:", json)
      return { ok: false, error: json.error?.detail ?? "Paddle refund failed." }
    }

    await markTransactionRefunded(transaction.id, amountCents ?? transaction.amount_cents)
    return { ok: true, error: null }
  }
}

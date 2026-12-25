import type { PaymentTransaction, Plan, Subscription, User } from "@prisma/client"
import { prisma } from "@/lib/db"
import type { BillingCycle, BillingGateway, CheckoutResult, OpResult } from "../types"
import { loadGatewayCredentials, type GatewayCredentials } from "../config"
import {
  dispatchSubscriptionEvent,
  hasPaidTransaction,
  isNewEvent,
  markTransactionRefunded,
  priceCentsForCycle,
  recordBillingEvent,
  recordTransaction,
  releaseEvent,
  upsertSubscription,
} from "../shared"
import { verifyHmacHex } from "../signatures"

const RAZORPAY_BASE = "https://api.razorpay.com/v1"

type Json = Record<string, unknown>
const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {})

/** RazorpayGateway::mapStatus — Razorpay statuses → the app's canonical vocabulary. */
export function mapRazorpayStatus(status: string): string {
  const s = (status || "").toLowerCase()
  switch (s) {
    case "active":
    case "authenticated":
      return "active"
    case "created":
    case "pending":
      return "incomplete"
    case "halted":
    case "paused":
      return "past_due"
    case "cancelled":
    case "completed":
    case "expired":
      return "canceled"
    default:
      return s
  }
}

/**
 * Razorpay recurring billing via the Subscriptions API — port of RazorpayGateway.
 *
 * Flow: create a Plan → create a Subscription (hosted `short_url` for mandate
 * authorization) → Razorpay charges each cycle and notifies us by webhook. All
 * amounts are in the smallest unit (paise), matching amount_cents 1:1.
 *
 *   - key_secret     → HTTP Basic auth.
 *   - webhook secret → the X-Razorpay-Signature HMAC on inbound webhooks.
 */
export class RazorpayGateway implements BillingGateway {
  readonly key = "razorpay" as const
  private keyId: string
  private keySecret: string
  private webhookSecret: string

  constructor(creds: GatewayCredentials | null) {
    this.keyId = creds?.creds.publishable_key ?? creds?.creds.key_id ?? ""
    this.keySecret = creds?.creds.secret_key ?? creds?.creds.key_secret ?? ""
    this.webhookSecret = creds?.creds.webhook_secret ?? ""
  }

  static async create(): Promise<RazorpayGateway> {
    return new RazorpayGateway(await loadGatewayCredentials("razorpay"))
  }

  name(): string {
    return "Razorpay"
  }

  isConfigured(): boolean {
    return this.keyId !== "" && this.keySecret !== ""
  }

  private authHeader(): string {
    return `Basic ${Buffer.from(`${this.keyId}:${this.keySecret}`).toString("base64")}`
  }

  private headers(): Record<string, string> {
    return {
      Authorization: this.authHeader(),
      Accept: "application/json",
      "Content-Type": "application/json",
    }
  }

  async createCheckout(user: User, plan: Plan, cycle: BillingCycle): Promise<CheckoutResult> {
    if (!this.isConfigured()) return { error: "Razorpay is not configured." }
    const priceCents = priceCentsForCycle(plan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { error: "Plan has no price for this billing cycle." }
    }
    const currency = (plan.currency_code || "INR").toUpperCase()
    const period = cycle === "year" ? "yearly" : "monthly"
    // Razorpay requires a finite cycle count; use a long horizon to emulate open-ended.
    const totalCount = cycle === "year" ? 10 : 120
    try {
      // 1) Create a plan (item.amount in paise).
      const planRes = await fetch(`${RAZORPAY_BASE}/plans`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({
          period,
          interval: 1,
          item: { name: plan.name, amount: priceCents, currency },
          notes: { plan_id: String(plan.id), billing_cycle: cycle },
        }),
      })
      const rzPlan = (await planRes.json().catch(() => ({}))) as {
        id?: string
        error?: { description?: string }
      }
      if (!planRes.ok) {
        console.error("[razorpay] create plan failed:", rzPlan)
        return { error: rzPlan.error?.description ?? "Razorpay plan creation failed." }
      }
      if (!rzPlan.id) return { error: "No plan ID in Razorpay response." }

      // 2) Create a subscription → short_url is the hosted authorization page.
      const body: Record<string, unknown> = {
        plan_id: rzPlan.id,
        total_count: totalCount,
        quantity: 1,
        customer_notify: 1,
        notes: { user_id: String(user.id), plan_id: String(plan.id), billing_cycle: cycle },
      }
      // A free trial delays the first charge.
      if ((plan.trial_days ?? 0) > 0) {
        body.start_at = Math.floor(Date.now() / 1000) + plan.trial_days * 86400
      }

      const subRes = await fetch(`${RAZORPAY_BASE}/subscriptions`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify(body),
      })
      const sub = (await subRes.json().catch(() => ({}))) as {
        id?: string
        short_url?: string
        error?: { description?: string }
      }
      if (!subRes.ok) {
        console.error("[razorpay] create subscription failed:", sub)
        return { error: sub.error?.description ?? "Razorpay subscription creation failed." }
      }
      if (!sub.short_url) return { error: "No checkout URL in Razorpay response." }
      return { url: sub.short_url, subscriptionId: sub.id }
    } catch (e) {
      return { error: (e as Error).message }
    }
  }

  async handleWebhook(req: Request): Promise<Response> {
    const payload = await req.text()

    // Signature verification is mandatory whenever a webhook secret is configured.
    if (this.webhookSecret) {
      if (!verifyHmacHex(payload, req.headers.get("x-razorpay-signature"), this.webhookSecret, "sha256")) {
        console.warn("[razorpay-webhook] signature verification failed")
        return new Response("Invalid signature", { status: 401 })
      }
    } else if (process.env.NODE_ENV === "production") {
      console.warn("[razorpay-webhook] webhook secret not configured in production")
      return new Response("Webhook secret not configured", { status: 401 })
    }

    let data: Json = {}
    try {
      data = obj(JSON.parse(payload || "{}"))
    } catch {
      data = {}
    }
    const event = String(data.event ?? "")
    const eventId = req.headers.get("x-razorpay-event-id") || String(data.id ?? "")
    if (eventId && !(await isNewEvent("razorpay", eventId))) {
      return new Response("OK", { status: 200 })
    }
    await recordBillingEvent({ gateway: "razorpay", eventId, eventType: event || "unknown", payload: data })

    try {
      switch (event) {
        case "subscription.activated":
        case "subscription.authenticated":
        case "subscription.resumed":
          await this.handleSubscriptionActivated(data)
          break
        case "subscription.charged":
          await this.handleSubscriptionCharged(data)
          break
        case "subscription.cancelled":
        case "subscription.completed":
        case "subscription.expired":
          await this.handleSubscriptionEnded(data, "canceled")
          break
        case "subscription.halted":
        case "subscription.pending":
        case "subscription.paused":
          await this.handleSubscriptionEnded(data, "past_due")
          break
        default:
          break
      }
    } catch (e) {
      console.error("[razorpay-webhook] handler failed:", event, (e as Error).message)
      // Release the idempotency lock so Razorpay's automatic retry can reprocess.
      if (eventId) await releaseEvent("razorpay", eventId)
      return new Response("Handler error", { status: 500 })
    }
    return new Response("OK", { status: 200 })
  }

  private subscriptionEntity(data: Json): Json {
    return obj(obj(obj(data.payload).subscription).entity)
  }

  /** RazorpayGateway::handleSubscriptionActivated (also activated/resumed re-sync). */
  private async handleSubscriptionActivated(data: Json): Promise<void> {
    const entity = this.subscriptionEntity(data)
    const subId = String(entity.id ?? "")
    const notes = obj(entity.notes)
    const userId = Number(notes.user_id ?? 0)
    const planId = Number(notes.plan_id ?? 0)
    const billingCycle: BillingCycle = notes.billing_cycle === "year" ? "year" : "month"
    if (!subId || !userId || !planId) return

    const currentEnd = Number(entity.current_end ?? 0)
    const { subscription, created } = await upsertSubscription({
      gateway: "razorpay",
      gatewaySubscriptionId: subId,
      userId,
      planId,
      billingCycle,
      status: mapRazorpayStatus(String(entity.status ?? "active")),
      startsAt: new Date(),
      endsAt: null,
      renewsAt: currentEnd ? new Date(currentEnd * 1000) : null,
    })
    if (created) await dispatchSubscriptionEvent("subscription.started", "razorpay", subscription)
  }

  /** RazorpayGateway::handleSubscriptionCharged */
  private async handleSubscriptionCharged(data: Json): Promise<void> {
    const subEntity = this.subscriptionEntity(data)
    const payEntity = obj(obj(obj(data.payload).payment).entity)
    const subId = String(subEntity.id ?? "")
    const paymentId = String(payEntity.id ?? "")
    if (!subId || !paymentId) return

    // The charge event can arrive before/without an activation event — ensure the
    // local subscription exists (idempotent upsert) before recording the payment.
    await this.handleSubscriptionActivated(data)

    const subscription = await prisma.subscription.findFirst({
      where: { gateway: "razorpay", gateway_subscription_id: subId },
    })

    // A prior paid transaction means this is a recurring renewal, not the first charge.
    const isRenewal = subscription ? await hasPaidTransaction("razorpay", subscription.id) : false
    const amountCents = Number(payEntity.amount ?? 0)
    const currency = String(payEntity.currency ?? "INR").toUpperCase()

    const { created } = await recordTransaction({
      gateway: "razorpay",
      gatewayTransactionId: paymentId,
      userId: subscription?.user_id ?? null,
      subscriptionId: subscription?.id ?? null,
      amountCents,
      currencyCode: currency,
      status: "paid",
      payload: payEntity,
    })
    if (!created || !subscription) return

    let updated = subscription
    const currentEnd = Number(subEntity.current_end ?? 0)
    if (currentEnd) {
      updated = await prisma.subscription.update({
        where: { id: subscription.id },
        data: { renews_at: new Date(currentEnd * 1000) },
      })
    }
    if (isRenewal) {
      await dispatchSubscriptionEvent("subscription.renewed", "razorpay", updated, {
        amount_cents: amountCents,
        currency,
      })
    }
  }

  /** cancelled/completed/expired → canceled; halted/pending/paused → past_due. */
  private async handleSubscriptionEnded(data: Json, status: "canceled" | "past_due"): Promise<void> {
    const subId = String(this.subscriptionEntity(data).id ?? "")
    if (!subId) return
    const existing = await prisma.subscription.findFirst({
      where: { gateway: "razorpay", gateway_subscription_id: subId },
    })
    if (!existing) return
    const updated = await prisma.subscription.update({
      where: { id: existing.id },
      data: status === "canceled" ? { status, ends_at: new Date() } : { status },
    })
    // Laravel only updates the row; the port also tells the subscriber (once).
    if (status === "canceled" && existing.status !== "canceled") {
      await dispatchSubscriptionEvent("subscription.cancelled", "razorpay", updated)
    }
  }

  async cancel(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "razorpay" || !this.isConfigured()) return false
    if (!subscription.gateway_subscription_id) return false
    const res = await fetch(
      `${RAZORPAY_BASE}/subscriptions/${encodeURIComponent(subscription.gateway_subscription_id)}/cancel`,
      { method: "POST", headers: this.headers(), body: JSON.stringify({ cancel_at_cycle_end: 0 }) }
    )
    if (res.ok) {
      const updated = await prisma.subscription.update({
        where: { id: subscription.id },
        data: { status: "canceled", ends_at: new Date() },
      })
      if (subscription.status !== "canceled") {
        await dispatchSubscriptionEvent("subscription.cancelled", "razorpay", updated)
      }
      return true
    }
    console.error("[razorpay] cancel failed:", subscription.id, await res.text().catch(() => ""))
    return false
  }

  async sync(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "razorpay" || !this.isConfigured()) return false
    if (!subscription.gateway_subscription_id) return false
    const res = await fetch(
      `${RAZORPAY_BASE}/subscriptions/${encodeURIComponent(subscription.gateway_subscription_id)}`,
      { headers: this.headers() }
    )
    if (!res.ok) return false
    const json = (await res.json().catch(() => ({}))) as { status?: string; current_end?: number }
    const currentEnd = Number(json.current_end ?? 0)
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        status: mapRazorpayStatus(json.status ?? subscription.status),
        renews_at: currentEnd ? new Date(currentEnd * 1000) : subscription.renews_at,
      },
    })
    return true
  }

  async changePlan(): Promise<OpResult> {
    // Razorpay subscription plan changes require a fresh mandate authorization.
    return { ok: false, error: "Plan changes for Razorpay require cancelling and re-subscribing." }
  }

  async fulfillCheckoutSession(): Promise<OpResult> {
    return { ok: false, error: "Razorpay fulfilment is handled via webhook." }
  }

  async refund(transaction: PaymentTransaction, amountCents?: number | null): Promise<OpResult> {
    if (!this.isConfigured()) return { ok: false, error: "Razorpay is not configured." }

    const paymentId = transaction.gateway_transaction_id
    if (!paymentId) return { ok: false, error: "No gateway transaction ID for refund." }

    const body: Record<string, unknown> = {}
    if (amountCents) body.amount = amountCents // paise

    const res = await fetch(`${RAZORPAY_BASE}/payments/${encodeURIComponent(paymentId)}/refund`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: { description?: string } }
      console.error("[razorpay] refund failed:", json)
      return { ok: false, error: json.error?.description ?? "Razorpay refund failed." }
    }

    await markTransactionRefunded(transaction.id, amountCents ?? transaction.amount_cents)
    return { ok: true, error: null }
  }
}

import type { PaymentTransaction, Plan, Subscription, User } from "@prisma/client"
import { prisma } from "@/lib/db"
import type { BillingCycle, BillingGateway, CheckoutResult, OpResult } from "../types"
import {
  loadGatewayCredentials,
  SUCCESS_URL,
  CANCEL_URL,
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
  updateSubscriptionByGatewayId,
  upsertSubscription,
  claimCheckoutFulfilment,
  checkoutBelongsToUser,
} from "../shared"
import { notifyPaymentFailed } from "../notifier"
import { verifyStripeSignature } from "../signatures"

/**
 * Stripe gateway — FULLY wired against the Stripe REST API via fetch() (no SDK).
 *
 * - createCheckout: creates a Checkout Session in subscription mode, using the
 *   plan's catalog price id (stripe_monthly_id/stripe_yearly_id) when present,
 *   otherwise inline price_data.
 * - handleWebhook: verifies the Stripe-Signature header (when a webhook secret is
 *   configured), dedupes by event id, then handles checkout.session.completed →
 *   activate, invoice.paid → renew, customer.subscription.deleted → cancel.
 * - fulfillCheckoutSession: completes from the success-URL ?session_id when the
 *   webhook can't reach the host (e.g. localhost).
 *
 * The 2025+ Stripe API moved current_period_end onto the subscription's line
 * items, so the helpers read both the new and legacy locations.
 */

const STRIPE_API = "https://api.stripe.com/v1"

function toForm(obj: Record<string, unknown>, prefix = ""): string[] {
  // Encode nested objects/arrays into Stripe's bracketed form syntax.
  const parts: string[] = []
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined || value === null) continue
    const k = prefix ? `${prefix}[${key}]` : key
    if (Array.isArray(value)) {
      value.forEach((v, i) => {
        if (typeof v === "object" && v !== null) {
          parts.push(...toForm(v as Record<string, unknown>, `${k}[${i}]`))
        } else {
          parts.push(`${encodeURIComponent(`${k}[${i}]`)}=${encodeURIComponent(String(v))}`)
        }
      })
    } else if (typeof value === "object") {
      parts.push(...toForm(value as Record<string, unknown>, k))
    } else {
      parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(value))}`)
    }
  }
  return parts
}

export class StripeGateway implements BillingGateway {
  readonly key = "stripe" as const
  private secretKey: string
  private webhookSecret: string

  constructor(creds: GatewayCredentials | null) {
    this.secretKey = creds?.creds.secret_key ?? ""
    this.webhookSecret = creds?.creds.webhook_secret ?? ""
  }

  static async create(): Promise<StripeGateway> {
    return new StripeGateway(await loadGatewayCredentials("stripe"))
  }

  name(): string {
    return "Stripe"
  }

  isConfigured(): boolean {
    return this.secretKey !== "" && this.secretKey !== "0"
  }

  private async api<T = Record<string, unknown>>(
    path: string,
    method: "GET" | "POST",
    body?: Record<string, unknown>
  ): Promise<T> {
    const init: RequestInit = {
      method,
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
    }
    let url = `${STRIPE_API}${path}`
    if (body) {
      const encoded = toForm(body).join("&")
      if (method === "GET") url += `?${encoded}`
      else init.body = encoded
    }
    const res = await fetch(url, init)
    const json = (await res.json()) as T & { error?: { message?: string } }
    if (!res.ok) {
      throw new Error(json.error?.message || `Stripe API error (${res.status})`)
    }
    return json
  }

  async createCheckout(user: User, plan: Plan, cycle: BillingCycle): Promise<CheckoutResult> {
    if (!this.isConfigured()) return { error: "Stripe is not configured." }

    const priceCents = priceCentsForCycle(plan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { error: "Plan has no price for this billing cycle." }
    }

    try {
      const interval = cycle === "year" ? "year" : "month"
      const catalogPriceId = cycle === "year" ? plan.stripe_yearly_id : plan.stripe_monthly_id

      const lineItem: Record<string, unknown> = { quantity: 1 }
      if (catalogPriceId) {
        lineItem.price = catalogPriceId
      } else {
        // Inline price_data so checkout works with no pre-configured catalog price.
        lineItem.price_data = {
          currency: (plan.currency_code || "usd").toLowerCase(),
          unit_amount: priceCents,
          recurring: { interval },
          product_data: { name: `${plan.name} (${interval}ly)` },
        }
      }

      const successUrl =
        SUCCESS_URL + (SUCCESS_URL.includes("?") ? "&" : "?") + "session_id={CHECKOUT_SESSION_ID}"

      const params: Record<string, unknown> = {
        mode: "subscription",
        "payment_method_types[0]": "card",
        customer_email: user.email,
        success_url: successUrl,
        cancel_url: CANCEL_URL,
        line_items: [lineItem],
        metadata: {
          user_id: String(user.id),
          plan_id: String(plan.id),
          billing_cycle: cycle,
        },
        subscription_data: {
          metadata: { user_id: String(user.id), plan_id: String(plan.id) },
          ...(plan.trial_days && plan.trial_days > 0
            ? { trial_period_days: plan.trial_days }
            : {}),
        },
      }

      const session = await this.api<{ url?: string }>("/checkout/sessions", "POST", params)
      return { url: session.url }
    } catch (e) {
      return { error: (e as Error).message }
    }
  }

  // ── Webhook ────────────────────────────────────────────────────────────────

  /** Verify the Stripe-Signature header — see signatures.ts (300s replay tolerance). */
  private verifySignature(payload: string, header: string | null): boolean {
    return verifyStripeSignature(payload, header, this.webhookSecret)
  }

  async handleWebhook(req: Request): Promise<Response> {
    if (!this.isConfigured()) return new Response("Gateway not configured", { status: 503 })

    const payload = await req.text()
    const sig = req.headers.get("stripe-signature")

    let event: { id?: string; type?: string; data?: { object?: Record<string, unknown> } }
    if (this.webhookSecret) {
      if (!this.verifySignature(payload, sig)) {
        return new Response("Invalid signature", { status: 400 })
      }
      event = JSON.parse(payload)
    } else if (env_isProduction()) {
      return new Response("Webhook secret not configured", { status: 401 })
    } else {
      event = JSON.parse(payload)
    }

    const eventId = event.id ?? ""
    if (eventId && !(await isNewEvent("stripe", eventId))) {
      return new Response("OK", { status: 200 })
    }

    await recordBillingEvent({
      gateway: "stripe",
      eventId,
      eventType: event.type ?? "unknown",
      payload: event,
    })

    try {
      const obj = event.data?.object ?? {}
      switch (event.type) {
        case "checkout.session.completed":
          await this.handleCheckoutCompleted(obj)
          break
        case "customer.subscription.updated":
        case "customer.subscription.deleted":
        case "customer.subscription.created":
          await this.handleSubscriptionUpdated(obj)
          break
        case "invoice.paid":
        case "invoice.payment_succeeded":
          await this.handleInvoicePaid(obj)
          break
        case "invoice.payment_failed":
          await this.handleInvoicePaymentFailed(obj)
          break
        default:
          break
      }
    } catch (e) {
      // Release the dedupe lock so Stripe's retry can reprocess.
      if (eventId) await releaseEvent("stripe", eventId)
      console.error("[stripe-webhook] handler failed:", (e as Error).message)
      return new Response("Handler error", { status: 500 })
    }

    return new Response("OK", { status: 200 })
  }

  private async handleCheckoutCompleted(session: Record<string, unknown>): Promise<void> {
    const meta = (session.metadata ?? {}) as Record<string, string>
    const userId = Number(meta.user_id ?? 0)
    const planId = Number(meta.plan_id ?? 0)
    const billingCycle = (meta.billing_cycle as BillingCycle) ?? "month"
    const subId = typeof session.subscription === "string" ? session.subscription : ""
    if (!userId || !planId || !subId) return

    const plan = await prisma.plan.findUnique({ where: { id: planId } })

    let renewsAt: Date | null = null
    let trialEndsAt: Date | null =
      plan && plan.trial_days > 0 ? new Date(Date.now() + plan.trial_days * 86400000) : null
    let status = plan && plan.trial_days > 0 ? "trialing" : "active"

    try {
      const stripeSub = await this.api<Record<string, unknown>>(
        `/subscriptions/${subId}`,
        "GET",
        { "expand[0]": "items" }
      )
      status = (stripeSub.status as string) || status
      const periodEnd = subscriptionPeriodEnd(stripeSub)
      if (periodEnd) renewsAt = new Date(periodEnd * 1000)
      if (stripeSub.trial_end) trialEndsAt = new Date(Number(stripeSub.trial_end) * 1000)
    } catch {
      /* fall back to plan-derived defaults */
    }

    const { subscription, created } = await upsertSubscription({
      gateway: "stripe",
      gatewaySubscriptionId: subId,
      userId,
      planId,
      billingCycle,
      status,
      startsAt: new Date(),
      renewsAt,
      trialEndsAt,
    })

    if (created) await dispatchSubscriptionEvent("subscription.started", "stripe", subscription)
  }

  private async handleSubscriptionUpdated(sub: Record<string, unknown>): Promise<void> {
    const subId = String(sub.id ?? "")
    if (!subId) return
    const existing = await prisma.subscription.findFirst({
      where: { gateway: "stripe", gateway_subscription_id: subId },
    })
    if (!existing) return

    const prevStatus = existing.status
    const newStatus = String(sub.status ?? existing.status)
    const periodEnd = subscriptionPeriodEnd(sub)

    const updated = await updateSubscriptionByGatewayId("stripe", subId, {
      status: newStatus,
      endsAt: sub.cancel_at ? new Date(Number(sub.cancel_at) * 1000) : null,
      renewsAt: periodEnd ? new Date(periodEnd * 1000) : existing.renews_at,
      trialEndsAt: sub.trial_end ? new Date(Number(sub.trial_end) * 1000) : existing.trial_ends_at,
    })

    if (updated) {
      if (prevStatus !== "canceled" && newStatus === "canceled") {
        await dispatchSubscriptionEvent("subscription.cancelled", "stripe", updated)
      } else if (
        !["past_due", "unpaid", "incomplete_expired"].includes(prevStatus) &&
        ["past_due", "unpaid", "incomplete_expired"].includes(newStatus)
      ) {
        await dispatchSubscriptionEvent("subscription.expired", "stripe", updated)
      }
    }
  }

  private async handleInvoicePaid(invoice: Record<string, unknown>): Promise<void> {
    const subId = invoiceSubscriptionId(invoice)
    const subscription = subId
      ? await prisma.subscription.findFirst({
          where: { gateway: "stripe", gateway_subscription_id: subId },
        })
      : null

    const invoiceId = String(invoice.id ?? "")
    if (invoiceId) {
      await recordTransaction({
        gateway: "stripe",
        gatewayTransactionId: invoiceId,
        userId: subscription?.user_id ?? null,
        subscriptionId: subscription?.id ?? null,
        amountCents: Number(invoice.amount_paid ?? 0),
        currencyCode: String(invoice.currency ?? "").toUpperCase(),
        status: "paid",
        payload: invoice,
      })
    }

    if (!subscription) return

    const periodEnd = invoicePeriodEnd(invoice)
    let renewed = subscription
    if (periodEnd) {
      renewed =
        (await updateSubscriptionByGatewayId("stripe", subId!, {
          renewsAt: new Date(periodEnd * 1000),
        })) ?? subscription
    }

    // Only a genuine recurring renewal fires the "renewed" event.
    if (invoice.billing_reason === "subscription_cycle") {
      await dispatchSubscriptionEvent("subscription.renewed", "stripe", renewed, {
        amount_cents: Number(invoice.amount_paid ?? 0),
        currency: String(invoice.currency ?? "USD").toUpperCase(),
      })
    }
  }

  private async handleInvoicePaymentFailed(invoice: Record<string, unknown>): Promise<void> {
    const subId = invoiceSubscriptionId(invoice)
    if (!subId) return
    const sub = await prisma.subscription.findFirst({
      where: { gateway: "stripe", gateway_subscription_id: subId },
    })
    if (!sub) return
    if (!["past_due", "unpaid", "canceled"].includes(sub.status)) {
      await prisma.subscription.update({ where: { id: sub.id }, data: { status: "past_due" } })
    }

    // Email the account owner + notify every workspace member
    // (StripeGateway::handleInvoicePaymentFailed).
    await notifyPaymentFailed(
      sub,
      String(invoice.id ?? "unknown"),
      Number(invoice.amount_due ?? 0),
      String(invoice.currency ?? "USD")
    )
  }

  // ── Fulfilment from the success URL ──────────────────────────────────────────

  async fulfillCheckoutSession(sessionId: string, expectedUserId?: number | null): Promise<OpResult> {
    if (!this.isConfigured()) return { ok: false, error: "Stripe not configured." }

    let session: Record<string, unknown>
    try {
      session = await this.api<Record<string, unknown>>(
        `/checkout/sessions/${sessionId}`,
        "GET",
        { "expand[0]": "subscription", "expand[1]": "subscription.latest_invoice" }
      )
    } catch (e) {
      return { ok: false, error: (e as Error).message }
    }

    const validStatuses = ["paid", "no_payment_required"]
    if (!validStatuses.includes(String(session.payment_status)) || !session.subscription) {
      return { ok: false, error: "Session not completed or no subscription." }
    }

    const meta = (session.metadata ?? {}) as Record<string, string>
    const userId = Number(meta.user_id ?? 0)
    const planId = Number(meta.plan_id ?? 0)
    const billingCycle = (meta.billing_cycle as BillingCycle) ?? "month"
    if (!userId || !planId) return { ok: false, error: "Missing user_id or plan_id in session." }

    // The session id is a bearer value out of the customer's URL bar: it may
    // only fulfil the account it was bought for.
    if (!checkoutBelongsToUser(userId, expectedUserId)) {
      return { ok: false, error: "This checkout belongs to another account." }
    }

    // Single-use: revisiting the success URL must not resurrect a subscription
    // that was cancelled or downgraded after the payment.
    if (!(await claimCheckoutFulfilment("stripe", sessionId, userId))) {
      return { ok: true, error: null }
    }

    const plan = await prisma.plan.findUnique({ where: { id: planId } })
    const subObj =
      typeof session.subscription === "object"
        ? (session.subscription as Record<string, unknown>)
        : null
    const subId = subObj ? String(subObj.id) : String(session.subscription)

    let renewsAt: Date | null = null
    let trialEndsAt: Date | null = null
    if (subObj) {
      const periodEnd = subscriptionPeriodEnd(subObj)
      if (periodEnd) renewsAt = new Date(periodEnd * 1000)
      if (subObj.trial_end) trialEndsAt = new Date(Number(subObj.trial_end) * 1000)
    }

    const isTrial = trialEndsAt !== null || (plan ? plan.trial_days > 0 : false)
    const status = isTrial ? "trialing" : "active"
    if (!trialEndsAt && isTrial && plan) {
      trialEndsAt = new Date(Date.now() + plan.trial_days * 86400000)
    }

    const { subscription, created } = await upsertSubscription({
      gateway: "stripe",
      gatewaySubscriptionId: subId,
      userId,
      planId,
      billingCycle,
      status,
      startsAt: new Date(),
      renewsAt,
      trialEndsAt,
    })

    if (created) await dispatchSubscriptionEvent("subscription.started", "stripe", subscription)

    // Record the first charge (skip $0 trial starts).
    const invoice =
      subObj && typeof subObj.latest_invoice === "object"
        ? (subObj.latest_invoice as Record<string, unknown>)
        : null
    let amountCents = 0
    let currency = "USD"
    let txId = String(session.id)
    if (invoice) {
      amountCents = Number(invoice.amount_paid ?? 0)
      currency = String(invoice.currency ?? "usd").toUpperCase()
      txId = String(invoice.id ?? session.id)
    } else {
      amountCents = Number(session.amount_total ?? 0)
      currency = String(session.currency ?? "usd").toUpperCase()
    }

    if (amountCents > 0) {
      await recordTransaction({
        gateway: "stripe",
        gatewayTransactionId: txId,
        userId,
        subscriptionId: subscription.id,
        amountCents,
        currencyCode: currency,
        status: "paid",
      })
    }

    return { ok: true, subscription }
  }

  // ── Lifecycle ────────────────────────────────────────────────────────────────

  async cancel(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "stripe" || !this.isConfigured()) return false
    if (!subscription.gateway_subscription_id) return false
    try {
      // subscriptions->cancel() = DELETE /v1/subscriptions/{id} (immediate). The
      // local row is only flipped when Stripe confirms, otherwise the customer
      // would look cancelled here while Stripe keeps charging them.
      const res = await fetch(
        `${STRIPE_API}/subscriptions/${encodeURIComponent(subscription.gateway_subscription_id)}`,
        { method: "DELETE", headers: { Authorization: `Bearer ${this.secretKey}` } }
      )
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {
          error?: { message?: string; code?: string }
        }
        // Already cancelled at Stripe → treat as success so the local row converges.
        const alreadyGone = res.status === 404 || body.error?.code === "resource_missing"
        if (!alreadyGone) {
          throw new Error(body.error?.message || `Stripe API error (${res.status})`)
        }
      }
      const updated = await prisma.subscription.update({
        where: { id: subscription.id },
        data: { status: "canceled", ends_at: new Date() },
      })
      await dispatchSubscriptionEvent("subscription.cancelled", "stripe", updated)
      return true
    } catch (e) {
      console.error("[stripe] cancel failed:", (e as Error).message)
      return false
    }
  }

  async sync(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "stripe" || !this.isConfigured()) return false
    if (!subscription.gateway_subscription_id) return false
    try {
      const sub = await this.api<Record<string, unknown>>(
        `/subscriptions/${subscription.gateway_subscription_id}`,
        "GET"
      )
      const periodEnd = subscriptionPeriodEnd(sub)
      await prisma.subscription.update({
        where: { id: subscription.id },
        data: {
          status: String(sub.status ?? subscription.status),
          ends_at: sub.cancel_at ? new Date(Number(sub.cancel_at) * 1000) : null,
          renews_at: periodEnd ? new Date(periodEnd * 1000) : subscription.renews_at,
          trial_ends_at: sub.trial_end
            ? new Date(Number(sub.trial_end) * 1000)
            : subscription.trial_ends_at,
        },
      })
      return true
    } catch (e) {
      console.error("[stripe] sync failed:", (e as Error).message)
      return false
    }
  }

  async changePlan(
    subscription: Subscription,
    newPlan: Plan,
    cycle: BillingCycle
  ): Promise<OpResult> {
    if (!this.isConfigured()) return { ok: false, error: "Stripe is not configured." }
    if (!subscription.gateway_subscription_id) {
      return { ok: false, error: "Subscription has no Stripe id." }
    }
    const newPriceId = cycle === "year" ? newPlan.stripe_yearly_id : newPlan.stripe_monthly_id
    if (!newPriceId) {
      return {
        ok: false,
        error: `New plan has no Stripe price configured for billing cycle '${cycle}'.`,
      }
    }
    try {
      const stripeSub = await this.api<{
        items?: { data?: { id: string }[] }
      }>(`/subscriptions/${subscription.gateway_subscription_id}`, "GET")
      const itemId = stripeSub.items?.data?.[0]?.id
      if (!itemId) return { ok: false, error: "Could not find subscription item on Stripe." }

      await this.api(`/subscriptions/${subscription.gateway_subscription_id}`, "POST", {
        items: [{ id: itemId, price: newPriceId }],
        proration_behavior: "create_prorations",
      })

      const updated = await prisma.subscription.update({
        where: { id: subscription.id },
        data: { plan_id: newPlan.id, billing_cycle: cycle, status: "active" },
      })
      await dispatchSubscriptionEvent("plan.changed", "stripe", updated, {
        old_plan_id: subscription.plan_id,
        new_plan_id: newPlan.id,
      })
      return { ok: true, error: null }
    } catch (e) {
      return { ok: false, error: (e as Error).message }
    }
  }

  async refund(transaction: PaymentTransaction, amountCents?: number | null): Promise<OpResult> {
    if (!this.isConfigured()) return { ok: false, error: "Stripe is not configured." }

    const gatewayTxId = transaction.gateway_transaction_id
    if (!gatewayTxId) return { ok: false, error: "No gateway transaction ID for refund." }

    try {
      // gateway_transaction_id is stored as the Stripe invoice id (in_xxx). Stripe
      // refunds require a charge or payment_intent id, so resolve it first.
      let paymentIntentId = gatewayTxId
      if (gatewayTxId.startsWith("in_")) {
        const invoice = await this.api<Record<string, unknown>>(`/invoices/${gatewayTxId}`, "GET", {
          "expand[0]": "payments",
        })
        const resolved = invoicePaymentIntentId(invoice)
        if (!resolved) return { ok: false, error: "Invoice has no payment intent to refund." }
        paymentIntentId = resolved
      }

      const params: Record<string, unknown> = { payment_intent: paymentIntentId }
      if (amountCents) params.amount = amountCents
      await this.api("/refunds", "POST", params)

      await markTransactionRefunded(transaction.id, amountCents ?? transaction.amount_cents)
      return { ok: true, error: null }
    } catch (e) {
      console.error("[stripe] refund failed:", (e as Error).message)
      return { ok: false, error: (e as Error).message }
    }
  }
}

/** invoice.payments[].payment.payment_intent (2025+) or legacy invoice.payment_intent. */
function invoicePaymentIntentId(invoice: Record<string, unknown>): string | null {
  const payments = (invoice.payments as { data?: unknown[] } | undefined)?.data
  const first = payments?.[0] as { payment?: { payment_intent?: unknown } } | undefined
  let pi: unknown = first?.payment?.payment_intent ?? (invoice.payment_intent as unknown)
  if (pi && typeof pi === "object") pi = (pi as { id?: string }).id
  return pi ? String(pi) : null
}

// ── Stripe API-shape helpers (new + legacy field locations) ───────────────────

function env_isProduction(): boolean {
  return process.env.NODE_ENV === "production"
}

/** current_period_end moved from the Subscription onto its line items. */
function subscriptionPeriodEnd(sub: Record<string, unknown>): number | null {
  const items = (sub.items as { data?: { current_period_end?: number }[] } | undefined)?.data
  const fromItem = items?.[0]?.current_period_end
  const end = fromItem ?? (sub.current_period_end as number | undefined)
  return end ? Number(end) : null
}

/** invoice.subscription moved to invoice.parent.subscription_details.subscription. */
function invoiceSubscriptionId(invoice: Record<string, unknown>): string | null {
  const parent = invoice.parent as
    | { subscription_details?: { subscription?: string | { id?: string } } }
    | undefined
  let sub: unknown =
    parent?.subscription_details?.subscription ?? (invoice.subscription as unknown)
  if (sub && typeof sub === "object") sub = (sub as { id?: string }).id
  return sub ? String(sub) : null
}

/** End of the period this invoice paid for — used to advance renews_at. */
function invoicePeriodEnd(invoice: Record<string, unknown>): number | null {
  const lines = (invoice.lines as { data?: { period?: { end?: number } }[] } | undefined)?.data
  let end: number | null = null
  for (const line of lines ?? []) {
    if (line.period?.end) end = line.period.end
  }
  return end ? Number(end) : null
}

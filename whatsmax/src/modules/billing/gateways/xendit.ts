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
  hasPaidTransaction,
  isNewEvent,
  markTransactionRefunded,
  priceCentsForCycle,
  recordBillingEvent,
  recordTransaction,
  releaseEvent,
  upsertSubscription,
} from "../shared"
import { verifyToken } from "../signatures"

const XENDIT_BASE = "https://api.xendit.co"

type Json = Record<string, unknown>
const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {})

/** XenditGateway::mapStatus — recurring-plan statuses → the app's vocabulary. */
export function mapXenditStatus(status: string): string {
  switch ((status || "").toUpperCase()) {
    case "ACTIVE":
      return "active"
    case "INACTIVE":
    case "INACTIVATED":
    case "STOPPED":
      return "canceled"
    case "PENDING":
    default:
      return "incomplete"
  }
}

/** The hosted authorization URL from a recurring plan's `actions` (AUTH first, else the first). */
export function xenditActionUrl(actions: unknown): string | null {
  if (!Array.isArray(actions)) return null
  const list = actions.map(obj)
  const auth = list.find((a) => a.action === "AUTH")
  const url = auth?.url ?? list[0]?.url
  return typeof url === "string" && url ? url : null
}

function addMonths(date: Date, months: number): Date {
  const d = new Date(date)
  d.setMonth(d.getMonth() + months)
  return d
}

function nextRenewal(cycle: string | null | undefined): Date {
  return addMonths(new Date(), cycle === "year" ? 12 : 1)
}

/**
 * Xendit recurring billing via the Recurring Plans API — port of XenditGateway.
 *
 *   1. Create or upsert a Xendit Customer (reference_id = app user ID).
 *   2. Create a Recurring Plan linked to that customer — Xendit returns an
 *      `actions[].url` hosted page for the first payment authorization.
 *   3. Customer authorizes → Xendit charges each cycle automatically and
 *      notifies us via `recurring.plan.payment_created` webhooks.
 *
 * Webhook authentication: the `x-callback-token` header must match the webhook
 * token configured in Xendit's dashboard. Amounts are passed through as
 * amount_cents exactly like Laravel (IDR plan prices must be set accordingly).
 */
export class XenditGateway implements BillingGateway {
  readonly key = "xendit" as const
  private secretKey: string
  private callbackToken: string

  constructor(creds: GatewayCredentials | null) {
    this.secretKey = creds?.creds.secret_key ?? ""
    this.callbackToken = creds?.creds.webhook_secret ?? creds?.creds.webhook_token ?? ""
  }

  static async create(): Promise<XenditGateway> {
    return new XenditGateway(await loadGatewayCredentials("xendit"))
  }

  name(): string {
    return "Xendit"
  }

  isConfigured(): boolean {
    return this.secretKey !== ""
  }

  /** Xendit uses HTTP Basic auth: secret key as username, empty password. */
  private headers(): Record<string, string> {
    return {
      Authorization: `Basic ${Buffer.from(`${this.secretKey}:`).toString("base64")}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    }
  }

  private async api<T = Json>(
    path: string,
    method: "GET" | "POST" | "PUT",
    body?: Record<string, unknown>
  ): Promise<{ ok: boolean; status: number; json: T & { message?: string } }> {
    const res = await fetch(`${XENDIT_BASE}${path}`, {
      method,
      headers: this.headers(),
      body: body ? JSON.stringify(body) : undefined,
    })
    const json = (await res.json().catch(() => ({}))) as T & { message?: string }
    return { ok: res.ok, status: res.status, json }
  }

  async createCheckout(user: User, plan: Plan, cycle: BillingCycle): Promise<CheckoutResult> {
    if (!this.isConfigured()) return { error: "Xendit is not configured." }
    const priceCents = priceCentsForCycle(plan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { error: "Plan has no price for this billing cycle." }
    }
    const currency = (plan.currency_code || "IDR").toUpperCase()
    const intervalCount = cycle === "year" ? 12 : 1
    const now = Math.floor(Date.now() / 1000)

    try {
      // 1) Create or update Xendit customer.
      const customerId = await this.upsertCustomer(user)
      if (!customerId) return { error: "Failed to create Xendit customer." }

      // 2) Create recurring plan (field-for-field XenditGateway::createCheckout).
      const anchor =
        (plan.trial_days ?? 0) > 0
          ? new Date(Date.now() + plan.trial_days * 86400000)
          : new Date()
      const body = {
        reference_id: `plan_${user.id}_${plan.id}_${cycle}_${now}`,
        customer_id: customerId,
        recurring_action: "PAYMENT",
        currency,
        amount: priceCents,
        payment_methods: [{ type: "CARD" }, { type: "EWALLET" }],
        schedule: {
          reference_id: `sched_${user.id}_${now}`,
          interval: "MONTH",
          interval_count: intervalCount,
          anchor_date: anchor.toISOString(),
          retry_interval: "DAY",
          retry_interval_count: 3,
          total_retry: 3,
          failed_attempt_notifications: [1, 3],
        },
        success_return_url: SUCCESS_URL,
        failure_return_url: CANCEL_URL,
        metadata: {
          user_id: String(user.id),
          plan_id: String(plan.id),
          billing_cycle: cycle,
        },
      }

      const res = await this.api<{ id?: string; actions?: unknown }>("/recurring/plans", "POST", body)
      if (!res.ok) {
        console.error("[xendit] create recurring plan failed:", res.json)
        return { error: res.json.message ?? "Xendit recurring plan creation failed." }
      }
      const url = xenditActionUrl(res.json.actions)
      if (!url) return { error: "No checkout URL in Xendit response." }
      return { url, subscriptionId: res.json.id }
    } catch (e) {
      return { error: (e as Error).message }
    }
  }

  /** XenditGateway::upsertCustomer — reference_id = user_{id}. */
  private async upsertCustomer(user: User): Promise<string | null> {
    const refId = `user_${user.id}`
    const email = user.email || `user${user.id}@placeholder.invalid`
    const name = user.name || "Customer"

    // Try to fetch the existing customer first (`data.0.id` or `0.id`).
    const getRes = await this.api<unknown>(`/customers?reference_id=${encodeURIComponent(refId)}`, "GET")
    if (getRes.ok) {
      const j: unknown = getRes.json
      const list = Array.isArray(j) ? j : obj(j).data
      const first = Array.isArray(list) ? obj(list[0]) : {}
      if (typeof first.id === "string" && first.id) return first.id
    }

    const createRes = await this.api<{ id?: string }>("/customers", "POST", {
      reference_id: refId,
      type: "INDIVIDUAL",
      individual_detail: { given_names: name },
      email,
    })
    if (!createRes.ok) {
      console.error("[xendit] create customer failed:", createRes.json)
      return null
    }
    return createRes.json.id ?? null
  }

  async handleWebhook(req: Request): Promise<Response> {
    // Verify callback token (XenditGateway::handleWebhook policy).
    const token = req.headers.get("x-callback-token") ?? ""
    if (this.callbackToken === "" && process.env.NODE_ENV === "production") {
      console.warn("[xendit-webhook] webhook token not configured in production — rejecting")
      return new Response("Webhook token not configured", { status: 401 })
    }
    if (this.callbackToken !== "" && !verifyToken(token, this.callbackToken)) {
      console.warn("[xendit-webhook] invalid callback token")
      return new Response("Unauthorized", { status: 401 })
    }

    let data: Json = {}
    try {
      data = obj(JSON.parse((await req.text()) || "{}"))
    } catch {
      data = {}
    }
    const event = String(data.event ?? "")
    const payload = obj(data.data)
    const rawId = payload.id ?? data.id
    const eventId = rawId !== undefined && rawId !== null && rawId !== "" ? `${rawId}_${event}` : ""

    if (eventId && !(await isNewEvent("xendit", eventId))) {
      return new Response("OK", { status: 200 })
    }
    await recordBillingEvent({ gateway: "xendit", eventId, eventType: event || "unknown", payload: data })

    try {
      switch (event) {
        case "recurring.plan.payment_created":
          await this.handlePaymentCreated(payload)
          break
        case "recurring.plan.activated":
          await this.handlePlanActivated(payload)
          break
        case "recurring.plan.inactivated":
        case "recurring.plan.stopped":
          await this.handlePlanInactivated(payload)
          break
        default:
          break
      }
    } catch (e) {
      console.error("[xendit-webhook] handler failed:", event, (e as Error).message)
      if (eventId) await releaseEvent("xendit", eventId)
      return new Response("Handler error", { status: 500 })
    }
    return new Response("OK", { status: 200 })
  }

  /** XenditGateway::handlePaymentCreated */
  private async handlePaymentCreated(payment: Json): Promise<void> {
    const planId = String(payment.recurring_plan_id ?? payment.plan_id ?? "")
    const paymentId = String(payment.id ?? "")
    const status = String(payment.status ?? "").toUpperCase()
    if (!planId || status !== "SUCCEEDED" || !paymentId) return

    const find = () =>
      prisma.subscription.findFirst({ where: { gateway: "xendit", gateway_subscription_id: planId } })

    let subscription = await find()
    if (!subscription) {
      // First payment — activate the subscription from plan metadata.
      await this.activateFromPlan(planId)
      subscription = await find()
    }

    const isRenewal = subscription ? await hasPaidTransaction("xendit", subscription.id) : false
    const amountCents = Number(payment.amount ?? 0)
    const currency = String(payment.currency ?? "IDR").toUpperCase()

    const { created } = await recordTransaction({
      gateway: "xendit",
      gatewayTransactionId: paymentId,
      userId: subscription?.user_id ?? null,
      subscriptionId: subscription?.id ?? null,
      amountCents,
      currencyCode: currency,
      status: "paid",
      payload: payment,
    })
    if (!created || !subscription) return

    const updated = await prisma.subscription.update({
      where: { id: subscription.id },
      data: { status: "active", renews_at: nextRenewal(subscription.billing_cycle) },
    })
    if (isRenewal) {
      await dispatchSubscriptionEvent("subscription.renewed", "xendit", updated, {
        amount_cents: amountCents,
        currency,
      })
    }
  }

  /** XenditGateway::activateFromPlan — fetch the plan to retrieve metadata. */
  private async activateFromPlan(xenditPlanId: string): Promise<void> {
    const res = await this.api<{ metadata?: Json }>(
      `/recurring/plans/${encodeURIComponent(xenditPlanId)}`,
      "GET"
    )
    if (!res.ok) return

    const meta = obj(res.json.metadata)
    const userId = Number(meta.user_id ?? 0)
    const planId = Number(meta.plan_id ?? 0)
    const billingCycle: BillingCycle = meta.billing_cycle === "year" ? "year" : "month"
    if (!userId || !planId) return

    const { subscription, created } = await upsertSubscription({
      gateway: "xendit",
      gatewaySubscriptionId: xenditPlanId,
      userId,
      planId,
      billingCycle,
      status: "active",
      startsAt: new Date(),
      endsAt: null,
      renewsAt: nextRenewal(billingCycle),
    })
    if (created) await dispatchSubscriptionEvent("subscription.started", "xendit", subscription)
  }

  private async handlePlanActivated(plan: Json): Promise<void> {
    const planId = String(plan.id ?? "")
    if (!planId) return
    await prisma.subscription.updateMany({
      where: { gateway: "xendit", gateway_subscription_id: planId },
      data: { status: "active" },
    })
  }

  private async handlePlanInactivated(plan: Json): Promise<void> {
    const planId = String(plan.id ?? "")
    if (!planId) return
    const existing = await prisma.subscription.findFirst({
      where: { gateway: "xendit", gateway_subscription_id: planId },
    })
    if (!existing) return
    const updated = await prisma.subscription.update({
      where: { id: existing.id },
      data: { status: "canceled", ends_at: new Date() },
    })
    // Laravel only updates the row; the port also tells the subscriber (once).
    if (existing.status !== "canceled") {
      await dispatchSubscriptionEvent("subscription.cancelled", "xendit", updated)
    }
  }

  async cancel(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "xendit" || !this.isConfigured()) return false
    if (!subscription.gateway_subscription_id) return false

    const res = await this.api(
      `/recurring/plans/${encodeURIComponent(subscription.gateway_subscription_id)}`,
      "PUT",
      { status: "INACTIVATED" }
    )
    if (res.ok) {
      const updated = await prisma.subscription.update({
        where: { id: subscription.id },
        data: { status: "canceled", ends_at: new Date() },
      })
      if (subscription.status !== "canceled") {
        await dispatchSubscriptionEvent("subscription.cancelled", "xendit", updated)
      }
      return true
    }
    console.error("[xendit] cancel failed:", subscription.id, res.json)
    return false
  }

  async sync(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "xendit" || !this.isConfigured()) return false
    if (!subscription.gateway_subscription_id) return false
    const res = await this.api<{ status?: string }>(
      `/recurring/plans/${encodeURIComponent(subscription.gateway_subscription_id)}`,
      "GET"
    )
    if (!res.ok) return false
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: { status: mapXenditStatus(String(res.json.status ?? "")) },
    })
    return true
  }

  async changePlan(): Promise<OpResult> {
    return { ok: false, error: "Plan changes for Xendit require cancelling and re-subscribing." }
  }

  async fulfillCheckoutSession(): Promise<OpResult> {
    return { ok: false, error: "Xendit fulfilment is handled via webhook." }
  }

  async refund(transaction: PaymentTransaction, amountCents?: number | null): Promise<OpResult> {
    if (!this.isConfigured()) return { ok: false, error: "Xendit is not configured." }

    // gateway_transaction_id is the recurring-cycle payment id recorded from
    // recurring.plan.payment_created — the id /refunds expects.
    const paymentId = transaction.gateway_transaction_id
    if (!paymentId) return { ok: false, error: "No gateway transaction ID for refund." }

    const body: Record<string, unknown> = { payment_id: paymentId, reason: "REQUESTED_BY_CUSTOMER" }
    // Same units as the plan `amount` (amount_cents passed through, as Laravel does).
    if (amountCents) body.amount = amountCents

    const res = await this.api("/refunds", "POST", body)
    if (!res.ok) {
      console.error("[xendit] refund failed:", transaction.id, res.json)
      return { ok: false, error: res.json.message ?? "Xendit refund failed." }
    }

    await markTransactionRefunded(transaction.id, amountCents ?? transaction.amount_cents)
    return { ok: true, error: null }
  }
}

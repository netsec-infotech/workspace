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

const PAYSTACK_BASE = "https://api.paystack.co"

/** PaystackGateway::mapStatus */
export function mapPaystackStatus(status: string): string {
  switch ((status || "").toLowerCase()) {
    case "active":
      return "active"
    case "non-renewing":
      return "canceled"
    case "attention":
      return "past_due"
    case "cancelled":
    case "canceled":
    case "completed":
      return "canceled"
    default:
      return "incomplete"
  }
}

function addMonths(date: Date, months: number): Date {
  const d = new Date(date)
  d.setMonth(d.getMonth() + months)
  return d
}

type Json = Record<string, unknown>
const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {})

/**
 * Paystack recurring billing via the Subscriptions API — port of PaystackGateway.
 *
 * Flow: create a Plan on Paystack → initialize a Transaction with the plan code
 * (the hosted checkout) → Paystack auto-creates the subscription after the first
 * charge → renewals arrive as charge.success webhooks. Amounts are in the
 * smallest subunit (kobo/cents), identical to amount_cents. Webhooks are
 * HMAC-SHA512 over the raw body (`x-paystack-signature`). Cancellation calls
 * /subscription/disable with the subscription code + email token, both kept in
 * gateway_metadata.
 */
export class PaystackGateway implements BillingGateway {
  readonly key = "paystack" as const
  private secretKey: string

  constructor(creds: GatewayCredentials | null) {
    this.secretKey = creds?.creds.secret_key ?? ""
  }

  static async create(): Promise<PaystackGateway> {
    return new PaystackGateway(await loadGatewayCredentials("paystack"))
  }

  name(): string {
    return "Paystack"
  }

  isConfigured(): boolean {
    return this.secretKey !== ""
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.secretKey}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    }
  }

  async createCheckout(user: User, plan: Plan, cycle: BillingCycle): Promise<CheckoutResult> {
    if (!this.isConfigured()) return { error: "Paystack is not configured." }
    const priceCents = priceCentsForCycle(plan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { error: "Plan has no price for this billing cycle." }
    }
    const currency = (plan.currency_code || "NGN").toUpperCase()
    const interval = cycle === "year" ? "annually" : "monthly"
    try {
      // 1) Create a plan on Paystack (idempotent: same name+interval+amount reuse it).
      const planRes = await fetch(`${PAYSTACK_BASE}/plan`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({
          name: `${plan.name} (${cycle})`,
          interval,
          amount: priceCents,
          currency,
          send_invoices: true,
          send_sms: false,
        }),
      })
      const planJson = (await planRes.json().catch(() => ({}))) as {
        data?: { plan_code?: string }
        message?: string
      }
      if (!planRes.ok) {
        console.error("[paystack] create plan failed:", planJson)
        return { error: planJson.message ?? "Paystack plan creation failed." }
      }
      const planCode = planJson.data?.plan_code
      if (!planCode) return { error: "No plan code in Paystack response." }

      // 2) Initialize a transaction with the plan code — the hosted checkout.
      const email = user.email || `user${user.id}@placeholder.invalid`
      const txBody: Record<string, unknown> = {
        email,
        amount: priceCents,
        currency,
        plan: planCode,
        callback_url: SUCCESS_URL,
        metadata: {
          user_id: String(user.id),
          plan_id: String(plan.id),
          billing_cycle: cycle,
          gateway: "paystack",
        },
      }
      if ((plan.trial_days ?? 0) > 0) {
        txBody.plan_trial_end = new Date(Date.now() + plan.trial_days * 86400000)
          .toISOString()
          .slice(0, 10)
      }

      const txRes = await fetch(`${PAYSTACK_BASE}/transaction/initialize`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify(txBody),
      })
      const txJson = (await txRes.json().catch(() => ({}))) as {
        data?: { authorization_url?: string }
        message?: string
      }
      if (!txRes.ok) {
        console.error("[paystack] initialize transaction failed:", txJson)
        return { error: txJson.message ?? "Paystack checkout initialization failed." }
      }
      const url = txJson.data?.authorization_url
      if (!url) return { error: "No authorization URL in Paystack response." }
      return { url }
    } catch (e) {
      return { error: (e as Error).message }
    }
  }

  async handleWebhook(req: Request): Promise<Response> {
    const payload = await req.text()

    // HMAC-SHA512 of the raw body keyed by the secret key — always enforced.
    if (!verifyHmacHex(payload, req.headers.get("x-paystack-signature"), this.secretKey, "sha512")) {
      console.warn("[paystack-webhook] signature verification failed")
      return new Response("Invalid signature", { status: 401 })
    }

    let data: { event?: string; data?: Json } = {}
    try {
      data = JSON.parse(payload || "{}") ?? {}
    } catch {
      data = {}
    }
    const event = data.event ?? ""
    const body = obj(data.data)
    const rawId = body.id
    // Laravel keys on `{data.id}_{event}`.
    const eventId = rawId !== undefined && rawId !== null ? `${rawId}_${event}` : ""
    if (eventId && !(await isNewEvent("paystack", eventId))) {
      return new Response("OK", { status: 200 })
    }
    await recordBillingEvent({ gateway: "paystack", eventId, eventType: event || "unknown", payload: data })

    try {
      switch (event) {
        case "subscription.create":
          await this.handleSubscriptionCreate(body)
          break
        case "charge.success":
          await this.handleChargeSuccess(body)
          break
        case "subscription.disable":
        case "subscription.not_renew":
          await this.handleSubscriptionDisabled(body)
          break
        case "invoice.payment_failed":
          await this.handleInvoiceFailed(body)
          break
        default:
          break
      }
    } catch (e) {
      console.error("[paystack-webhook] handler failed:", event, (e as Error).message)
      if (eventId) await releaseEvent("paystack", eventId)
      return new Response("Handler error", { status: 500 })
    }
    return new Response("OK", { status: 200 })
  }

  /** PaystackGateway::handleSubscriptionCreate */
  private async handleSubscriptionCreate(sub: Json): Promise<void> {
    const subCode = String(sub.subscription_code ?? "")
    const emailToken = String(sub.email_token ?? "")
    const metadata = obj(sub.metadata)
    let userId = Number(metadata.user_id ?? 0)
    const planId = Number(metadata.plan_id ?? 0)
    const billingCycle: BillingCycle = metadata.billing_cycle === "year" ? "year" : "month"

    // Recover the user from the customer email if metadata is missing.
    const customerEmail = obj(sub.customer).email
    if (!userId && typeof customerEmail === "string" && customerEmail) {
      const u = await prisma.user.findFirst({ where: { email: customerEmail }, select: { id: true } })
      userId = u?.id ?? 0
    }
    if (!subCode || !userId) return

    // Laravel stores `plan_id ?: null`; plan_id is NOT NULL in Prisma, so a
    // subscription.create without a resolvable plan is skipped (charge.success
    // re-runs this with the same payload once the plan is known).
    if (!planId) {
      console.warn("[paystack] subscription.create without plan_id metadata:", subCode)
      return
    }

    const next = sub.next_payment_date
    const nextPaymentDate =
      typeof next === "string" && next ? new Date(next) : addMonths(new Date(), 1)

    const { subscription, created } = await upsertSubscription({
      gateway: "paystack",
      gatewaySubscriptionId: subCode,
      userId,
      planId,
      billingCycle,
      status: "active",
      startsAt: new Date(),
      endsAt: null,
      renewsAt: nextPaymentDate,
      metadata: {
        subscription_code: subCode,
        email_token: emailToken,
        currency: String(obj(sub.plan).currency ?? "NGN").toUpperCase(),
      },
    })
    if (created) await dispatchSubscriptionEvent("subscription.started", "paystack", subscription)
  }

  /** PaystackGateway::handleChargeSuccess */
  private async handleChargeSuccess(charge: Json): Promise<void> {
    const txRef = String(charge.reference ?? "")
    const subCode = String(charge.subscription_code ?? obj(charge.plan_object).subscription_code ?? "")

    // Only process charges that belong to a subscription.
    if (!subCode && !charge.plan) return
    if (!txRef) return

    const find = () =>
      subCode
        ? prisma.subscription.findFirst({ where: { gateway: "paystack", gateway_subscription_id: subCode } })
        : Promise.resolve(null)

    let subscription = await find()
    if (!subscription) {
      // The charge can fire before subscription.create.
      await this.handleSubscriptionCreate(obj(charge.subscription_data))
      subscription = await find()
    }

    const isRenewal = subscription ? await hasPaidTransaction("paystack", subscription.id) : false
    const amountCents = Number(charge.amount ?? 0)
    const currency = String(charge.currency ?? "NGN").toUpperCase()

    const { created } = await recordTransaction({
      gateway: "paystack",
      gatewayTransactionId: txRef,
      userId: subscription?.user_id ?? null,
      subscriptionId: subscription?.id ?? null,
      amountCents,
      currencyCode: currency,
      status: "paid",
      payload: charge,
    })
    if (!created || !subscription) return

    const next = obj(charge.subscription_data).next_payment_date
    const nextDate = typeof next === "string" && next ? new Date(next) : addMonths(new Date(), 1)
    const updated = await prisma.subscription.update({
      where: { id: subscription.id },
      data: { renews_at: nextDate, status: "active" },
    })
    if (isRenewal) {
      await dispatchSubscriptionEvent("subscription.renewed", "paystack", updated, {
        amount_cents: amountCents,
        currency,
      })
    }
  }

  /** subscription.disable / subscription.not_renew */
  private async handleSubscriptionDisabled(sub: Json): Promise<void> {
    const subCode = String(sub.subscription_code ?? "")
    if (!subCode) return
    const existing = await prisma.subscription.findFirst({
      where: { gateway: "paystack", gateway_subscription_id: subCode },
    })
    if (!existing) return
    const updated = await prisma.subscription.update({
      where: { id: existing.id },
      data: { status: "canceled", ends_at: new Date() },
    })
    if (existing.status !== "canceled") {
      await dispatchSubscriptionEvent("subscription.cancelled", "paystack", updated)
    }
  }

  /** invoice.payment_failed → past_due (PaystackGateway::handleInvoiceFailed) */
  private async handleInvoiceFailed(invoice: Json): Promise<void> {
    const subCode = String(obj(invoice.subscription).subscription_code ?? "")
    if (!subCode) return
    await prisma.subscription.updateMany({
      where: { gateway: "paystack", gateway_subscription_id: subCode },
      data: { status: "past_due" },
    })
  }

  async cancel(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "paystack" || !this.isConfigured()) return false

    const meta = (subscription.gateway_metadata ?? {}) as Record<string, string>
    const code = meta.subscription_code || subscription.gateway_subscription_id || ""
    const token = meta.email_token || ""

    const markCanceled = async () => {
      const updated = await prisma.subscription.update({
        where: { id: subscription.id },
        data: { status: "canceled", ends_at: new Date() },
      })
      if (subscription.status !== "canceled") {
        await dispatchSubscriptionEvent("subscription.cancelled", "paystack", updated)
      }
    }

    if (!code || !token) {
      // Laravel: warn and mark locally even if the API can't be called.
      console.warn("[paystack] cancel: missing subscription_code or email_token:", subscription.id)
      await markCanceled()
      return true
    }

    const res = await fetch(`${PAYSTACK_BASE}/subscription/disable`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ code, token }),
    })
    if (res.ok) {
      await markCanceled()
      return true
    }
    console.error("[paystack] cancel failed:", subscription.id, await res.json().catch(() => ({})))
    return false
  }

  async sync(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "paystack" || !this.isConfigured()) return false
    const code = subscription.gateway_subscription_id
    if (!code) return false

    const res = await fetch(`${PAYSTACK_BASE}/subscription/${encodeURIComponent(code)}`, {
      headers: this.headers(),
    })
    if (!res.ok) return false
    const json = (await res.json().catch(() => ({}))) as { data?: Json }
    const data = obj(json.data)
    const next = data.next_payment_date
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        status: mapPaystackStatus(String(data.status ?? "")),
        renews_at: typeof next === "string" && next ? new Date(next) : subscription.renews_at,
      },
    })
    return true
  }

  async changePlan(): Promise<OpResult> {
    // Paystack does not expose a plan-change API; cancel and re-subscribe.
    return { ok: false, error: "Plan changes for Paystack require cancelling and re-subscribing." }
  }

  async fulfillCheckoutSession(): Promise<OpResult> {
    return { ok: false, error: "Paystack fulfilment is handled via webhook." }
  }

  async refund(transaction: PaymentTransaction, amountCents?: number | null): Promise<OpResult> {
    if (!this.isConfigured()) return { ok: false, error: "Paystack is not configured." }

    const txRef = transaction.gateway_transaction_id
    if (!txRef) return { ok: false, error: "No gateway transaction ID for refund." }

    const body: Record<string, unknown> = { transaction: txRef }
    if (amountCents) body.amount = amountCents

    const res = await fetch(`${PAYSTACK_BASE}/refund`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { message?: string }
      console.error("[paystack] refund failed:", json)
      return { ok: false, error: json.message ?? "Paystack refund failed." }
    }

    await markTransactionRefunded(transaction.id, amountCents ?? transaction.amount_cents)
    return { ok: true, error: null }
  }
}

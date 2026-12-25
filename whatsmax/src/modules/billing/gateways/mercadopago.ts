import crypto from "crypto"
import type { PaymentTransaction, Plan, Subscription, User } from "@prisma/client"
import { prisma } from "@/lib/db"
import type { BillingCycle, BillingGateway, CheckoutResult, OpResult } from "../types"
import {
  loadGatewayCredentials,
  SUCCESS_URL,
  webhookUrl,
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

/**
 * Mercado Pago (Latin America) — recurring billing via the Preapproval API.
 * Markets: Brazil, Argentina, Mexico, Chile, Colombia, Peru, Uruguay.
 *
 * Flow:
 *   1. Create a Preapproval (POST /preapproval) with the recurring amount + interval
 *      and status "pending". Returns an init_point hosted page.
 *   2. The payer authorizes → the preapproval becomes "authorized" and Mercado Pago
 *      charges each interval automatically.
 *   3. Each recurring charge is an "authorized payment" notified via webhook
 *      (topic=subscription_authorized_payment); preapproval lifecycle via
 *      topic=subscription_preapproval.
 *
 * Webhook security: if a signing secret is configured, the x-signature header
 * (ts + v1 HMAC-SHA256 over "id:<data.id>;request-id:<x-request-id>;ts:<ts>;") is
 * verified. Otherwise every resource is re-fetched from the API before we trust it.
 *
 * Amounts: Mercado Pago uses MAJOR units (e.g. 10.00); we divide amount_cents by 100.
 *
 * Port of app/Services/Billing/MercadoPagoGateway.php.
 */
const MP_BASE = "https://api.mercadopago.com"

export class MercadoPagoGateway implements BillingGateway {
  readonly key = "mercadopago" as const
  private accessToken: string
  private webhookSecret: string

  constructor(creds: GatewayCredentials | null) {
    this.accessToken = creds?.creds.secret_key ?? creds?.creds.access_token ?? ""
    this.webhookSecret = creds?.creds.webhook_secret ?? ""
  }

  static async create(): Promise<MercadoPagoGateway> {
    return new MercadoPagoGateway(await loadGatewayCredentials("mercadopago"))
  }

  name(): string {
    return "Mercado Pago"
  }

  isConfigured(): boolean {
    return this.accessToken !== ""
  }

  private headers(): Record<string, string> {
    return { Authorization: `Bearer ${this.accessToken}`, "Content-Type": "application/json" }
  }

  async createCheckout(user: User, plan: Plan, cycle: BillingCycle): Promise<CheckoutResult> {
    if (!this.isConfigured()) return { error: "Mercado Pago is not configured." }
    const priceCents = priceCentsForCycle(plan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { error: "Plan has no price for this billing cycle." }
    }
    const currency = (plan.currency_code || "BRL").toUpperCase()
    const amount = Math.round((priceCents / 100) * 100) / 100

    const autoRecurring: Record<string, unknown> = {
      frequency: cycle === "year" ? 12 : 1,
      frequency_type: "months",
      transaction_amount: amount,
      currency_id: currency,
    }
    if ((plan.trial_days ?? 0) > 0) {
      autoRecurring.free_trial = { frequency: plan.trial_days, frequency_type: "days" }
    }

    try {
      const res = await fetch(`${MP_BASE}/preapproval`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({
          reason: `${plan.name} (${cycle})`,
          external_reference: `user_${user.id}_plan_${plan.id}_${cycle}`,
          payer_email: user.email ?? `user${user.id}@placeholder.invalid`,
          auto_recurring: autoRecurring,
          back_url: SUCCESS_URL,
          notification_url: webhookUrl("mercadopago"),
          status: "pending",
        }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        init_point?: string
        sandbox_init_point?: string
        message?: string
      }
      if (!res.ok) return { error: json.message ?? "Mercado Pago checkout creation failed." }
      const url = json.init_point ?? json.sandbox_init_point
      if (!url) return { error: "No init_point in Mercado Pago response." }
      return { url }
    } catch (e) {
      return { error: (e as Error).message }
    }
  }

  async handleWebhook(req: Request): Promise<Response> {
    const url = new URL(req.url)
    let bodyType = ""
    let bodyDataId = ""
    try {
      const contentType = req.headers.get("content-type") ?? ""
      if (contentType.includes("application/json")) {
        const body = (await req.json().catch(() => ({}))) as {
          type?: string
          topic?: string
          data?: { id?: string }
        }
        bodyType = body.type ?? body.topic ?? ""
        bodyDataId = String(body.data?.id ?? "")
      }
    } catch {
      /* fall through to query params */
    }

    const type =
      bodyType ||
      url.searchParams.get("type") ||
      url.searchParams.get("topic") ||
      ""
    const dataId =
      bodyDataId ||
      url.searchParams.get("data.id") ||
      url.searchParams.get("id") ||
      ""

    if (!dataId) return new Response("OK", { status: 200 })

    if (!this.verifySignature(req, dataId)) {
      return new Response("Invalid signature", { status: 401 })
    }

    const eventId = `${type}_${dataId}`
    if (!(await isNewEvent("mercadopago", eventId))) {
      return new Response("OK", { status: 200 })
    }
    await recordBillingEvent({
      gateway: "mercadopago",
      eventId,
      eventType: type || "unknown",
      payload: { type, data_id: dataId },
    })

    try {
      switch (type) {
        case "subscription_preapproval":
        case "preapproval":
          await this.handlePreapproval(dataId)
          break
        case "subscription_authorized_payment":
          await this.handleAuthorizedPayment(dataId)
          break
        default:
          break
      }
    } catch (e) {
      await releaseEvent("mercadopago", eventId)
      console.error("[mercadopago-webhook] handler failed:", (e as Error).message)
      return new Response("Handler error", { status: 500 })
    }

    return new Response("OK", { status: 200 })
  }

  /** x-signature verification: manifest "id:<data.id>;request-id:<x-request-id>;ts:<ts>;". */
  private verifySignature(req: Request, dataId: string): boolean {
    if (this.webhookSecret === "") return true // rely on API re-fetch for trust.
    const signature = req.headers.get("x-signature") ?? ""
    const requestId = req.headers.get("x-request-id") ?? ""
    if (signature === "") return false

    let ts = ""
    let v1 = ""
    for (const part of signature.split(",")) {
      const kv = part.trim().split("=")
      if (kv.length !== 2) continue
      const k = kv[0].trim()
      const v = kv[1].trim()
      if (k === "ts") ts = v
      else if (k === "v1") v1 = v
    }
    if (ts === "" || v1 === "") return false

    const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`
    const expected = crypto.createHmac("sha256", this.webhookSecret).update(manifest).digest("hex")
    return safeEqual(expected, v1)
  }

  private async handlePreapproval(preapprovalId: string): Promise<void> {
    const res = await fetch(`${MP_BASE}/preapproval/${preapprovalId}`, { headers: this.headers() })
    if (!res.ok) return
    const data = (await res.json()) as {
      status?: string
      external_reference?: string
      auto_recurring?: { currency_id?: string }
    }
    const status = (data.status ?? "").toLowerCase()
    const [userId, planId, cycle] = parseReference(data.external_reference ?? "")
    if (!userId || !planId) return

    if (["cancelled", "canceled"].includes(status)) {
      const sub = await prisma.subscription.findFirst({
        where: { gateway: "mercadopago", gateway_subscription_id: preapprovalId },
      })
      if (sub) {
        await prisma.subscription.update({
          where: { id: sub.id },
          data: { status: "canceled", ends_at: new Date() },
        })
      }
      return
    }
    if (status === "paused") {
      const sub = await prisma.subscription.findFirst({
        where: { gateway: "mercadopago", gateway_subscription_id: preapprovalId },
      })
      if (sub) {
        await prisma.subscription.update({ where: { id: sub.id }, data: { status: "past_due" } })
      }
      return
    }
    if (status !== "authorized") return

    const currency = (data.auto_recurring?.currency_id ?? "BRL").toUpperCase()
    const renewsAt = cycle === "year" ? addMonths(new Date(), 12) : addMonths(new Date(), 1)
    const { subscription, created } = await upsertSubscription({
      gateway: "mercadopago",
      gatewaySubscriptionId: preapprovalId,
      userId,
      planId,
      billingCycle: cycle,
      status: "active",
      startsAt: new Date(),
      endsAt: null,
      renewsAt,
      metadata: { preapproval_id: preapprovalId, currency },
    })
    if (created) await dispatchSubscriptionEvent("subscription.started", "mercadopago", subscription)
  }

  private async handleAuthorizedPayment(authorizedPaymentId: string): Promise<void> {
    const res = await fetch(`${MP_BASE}/authorized_payments/${authorizedPaymentId}`, {
      headers: this.headers(),
    })
    if (!res.ok) return
    const data = (await res.json()) as {
      preapproval_id?: string
      status?: string
      transaction_amount?: number
      currency_id?: string
      payment?: { id?: string | number }
    }
    const preapprovalId = String(data.preapproval_id ?? "")
    const status = (data.status ?? "").toLowerCase()
    const paymentId = String(data.payment?.id ?? authorizedPaymentId)
    if (!preapprovalId || status !== "processed") return

    let subscription = await prisma.subscription.findFirst({
      where: { gateway: "mercadopago", gateway_subscription_id: preapprovalId },
    })
    // Preapproval webhook may lag the first payment — recover the subscription now.
    if (!subscription) {
      await this.handlePreapproval(preapprovalId)
      subscription = await prisma.subscription.findFirst({
        where: { gateway: "mercadopago", gateway_subscription_id: preapprovalId },
      })
    }
    if (!subscription) return

    const isRenewal = await hasPaidTransaction("mercadopago", subscription.id)
    const meta = (subscription.gateway_metadata ?? {}) as Record<string, string>
    const amountCents = Math.round(Number(data.transaction_amount ?? 0) * 100)
    const currency = (data.currency_id ?? meta.currency ?? "BRL").toUpperCase()

    const { created } = await recordTransaction({
      gateway: "mercadopago",
      gatewayTransactionId: paymentId,
      userId: subscription.user_id,
      subscriptionId: subscription.id,
      amountCents,
      currencyCode: currency,
      status: "paid",
      payload: data,
    })
    if (!created) return

    const renewsAt =
      subscription.billing_cycle === "year" ? addMonths(new Date(), 12) : addMonths(new Date(), 1)
    const updated = await prisma.subscription.update({
      where: { id: subscription.id },
      data: { status: "active", renews_at: renewsAt },
    })

    if (isRenewal) {
      await dispatchSubscriptionEvent("subscription.renewed", "mercadopago", updated, {
        amount_cents: amountCents,
        currency,
      })
    }
  }

  async cancel(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "mercadopago" || !this.isConfigured()) return false
    const res = await fetch(`${MP_BASE}/preapproval/${subscription.gateway_subscription_id}`, {
      method: "PUT",
      headers: this.headers(),
      body: JSON.stringify({ status: "cancelled" }),
    })
    if (res.ok) {
      const updated = await prisma.subscription.update({
        where: { id: subscription.id },
        data: { status: "canceled", ends_at: new Date() },
      })
      await dispatchSubscriptionEvent("subscription.cancelled", "mercadopago", updated)
      return true
    }
    console.error("[mercadopago] cancel failed:", await res.json().catch(() => ({})))
    return false
  }

  async sync(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "mercadopago" || !this.isConfigured()) return false
    const res = await fetch(`${MP_BASE}/preapproval/${subscription.gateway_subscription_id}`, {
      headers: this.headers(),
    })
    if (!res.ok) return false
    const json = (await res.json()) as { status?: string }
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: { status: mapMpStatus(json.status ?? "") },
    })
    return true
  }

  async changePlan(subscription: Subscription, newPlan: Plan, cycle: BillingCycle): Promise<OpResult> {
    if (subscription.gateway !== "mercadopago" || !this.isConfigured()) {
      return { ok: false, error: "Mercado Pago is not configured." }
    }
    // Mercado Pago can update the recurring amount in place, but not the interval.
    if ((subscription.billing_cycle ?? "month") !== cycle) {
      return {
        ok: false,
        error: "Changing billing interval on Mercado Pago requires cancelling and re-subscribing.",
      }
    }
    const priceCents = priceCentsForCycle(newPlan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { ok: false, error: "New plan has no price for this billing cycle." }
    }
    const meta = (subscription.gateway_metadata ?? {}) as Record<string, string>
    const currency = (newPlan.currency_code || meta.currency || "BRL").toUpperCase()

    const res = await fetch(`${MP_BASE}/preapproval/${subscription.gateway_subscription_id}`, {
      method: "PUT",
      headers: this.headers(),
      body: JSON.stringify({
        auto_recurring: {
          transaction_amount: Math.round((priceCents / 100) * 100) / 100,
          currency_id: currency,
        },
      }),
    })
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { message?: string }
      return { ok: false, error: json.message ?? "Mercado Pago plan change failed." }
    }
    const updated = await prisma.subscription.update({
      where: { id: subscription.id },
      data: { plan_id: newPlan.id },
    })
    await dispatchSubscriptionEvent("plan.changed", "mercadopago", updated, {
      old_plan_id: subscription.plan_id,
      new_plan_id: newPlan.id,
    })
    return { ok: true, error: null }
  }

  async refund(transaction: PaymentTransaction, amountCents?: number | null): Promise<OpResult> {
    if (!this.isConfigured()) return { ok: false, error: "Mercado Pago is not configured." }
    const paymentId = transaction.gateway_transaction_id
    if (!paymentId) return { ok: false, error: "No gateway transaction ID for refund." }

    const body: Record<string, unknown> = {}
    if (amountCents) body.amount = Math.round((amountCents / 100) * 100) / 100

    const res = await fetch(`${MP_BASE}/v1/payments/${paymentId}/refunds`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { message?: string }
      console.error("[mercadopago] refund failed:", json)
      return { ok: false, error: json.message ?? "Mercado Pago refund failed." }
    }
    await markTransactionRefunded(transaction.id, amountCents ?? transaction.amount_cents)
    return { ok: true, error: null }
  }

  async fulfillCheckoutSession(): Promise<OpResult> {
    return { ok: false, error: "Mercado Pago fulfilment is handled via webhook." }
  }
}

/** Parse a "user_<id>_plan_<id>_<month|year>" external reference. */
function parseReference(ref: string): [number, number, BillingCycle] {
  const m = ref.match(/^user_(\d+)_plan_(\d+)_(month|year)$/)
  if (m) return [Number(m[1]), Number(m[2]), m[3] as BillingCycle]
  return [0, 0, "month"]
}

function mapMpStatus(status: string): string {
  switch (status.toLowerCase()) {
    case "authorized":
      return "active"
    case "pending":
      return "incomplete"
    case "paused":
      return "past_due"
    case "cancelled":
    case "canceled":
      return "canceled"
    default:
      return "incomplete"
  }
}

function safeEqual(a: string, b: string): boolean {
  try {
    return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))
  } catch {
    return false
  }
}

/** Add N calendar months, mirroring Carbon's addMonth/addYear. */
function addMonths(date: Date, months: number): Date {
  const d = new Date(date)
  d.setMonth(d.getMonth() + months)
  return d
}

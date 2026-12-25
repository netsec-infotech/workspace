import crypto from "crypto"
import type { PaymentTransaction, Plan, Subscription, User } from "@prisma/client"
import { prisma } from "@/lib/db"
import type { BillingCycle, BillingGateway, CheckoutResult, OpResult } from "../types"
import { loadGatewayCredentials, SUCCESS_URL, type GatewayCredentials } from "../config"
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
import { verifyCashfreeSignature } from "../signatures"

/**
 * Cashfree recurring billing via the Subscriptions API (x-api-version 2025-01-01).
 * Port of app/Services/Billing/CashfreeGateway.php.
 *
 * Unlike Stripe/PayPal/Razorpay, Cashfree subscriptions do NOT return a hosted
 * redirect URL — they return a `subscription_session_id` that must be handed to
 * the Cashfree JS SDK on the front end. So createCheckout() returns a `checkout`
 * envelope (not a `url`): `{ provider: "cashfree", session_id, mode }`, consumed
 * by the SDK interstitial page (Laravel: client/Checkout/Sdk.jsx), which loads
 * https://sdk.cashfree.com/js/v3/cashfree.js and calls
 * `Cashfree({ mode }).subscriptionsCheckout({ subscriptionSessionId, redirectTarget: "_self" })`.
 * After authorization Cashfree redirects the customer to `subscription_meta.return_url`
 * and the subscription is activated by webhook.
 *
 * Amounts are in MAJOR currency units (rupees, decimals) — NOT the smallest unit.
 * Webhook signatures are base64(HMAC-SHA256(timestamp + rawBody)) keyed by the
 * client secret (`x-webhook-signature` / `x-webhook-timestamp`).
 */
const API_VERSION = "2025-01-01"

type Json = Record<string, unknown>

/** `$x['k'] ?? []` for nested objects. */
function obj(v: unknown): Json {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {}
}

/** `(string) ($x ?? '')`. */
function str(v: unknown): string {
  return v === null || v === undefined ? "" : String(v)
}

/** `(int) $x` — non-numeric strings become 0 like PHP's cast. */
function int(v: unknown): number {
  const n = Math.trunc(Number(v ?? 0))
  return Number.isFinite(n) ? n : 0
}

/** Carbon::parse — returns null for an empty/unparseable value. */
export function parseCashfreeDate(v: unknown): Date | null {
  const s = str(v)
  if (!s) return null
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Str::lower(Str::random($n)) — n random [a-z0-9] characters. */
export function randomLowerAlnum(length: number): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789"
  const bytes = crypto.randomBytes(length)
  let out = ""
  for (let i = 0; i < length; i++) out += alphabet[bytes[i] % alphabet.length]
  return out
}

/** Str::limit($value, $limit, '') — truncate and trim trailing whitespace. */
export function limitStr(value: string, limit: number): string {
  if (value.length <= limit) return value
  return value.slice(0, limit).trimEnd()
}

/** Cashfree subscription statuses → the app's canonical status vocabulary (CashfreeGateway::mapStatus). */
export function mapCashfreeStatus(status: string): string {
  switch (status.toUpperCase()) {
    case "ACTIVE":
      return "active"
    case "INITIALIZED":
    case "BANK_APPROVAL_PENDING":
      return "incomplete"
    case "ON_HOLD":
    case "CUSTOMER_PAUSED":
      return "past_due"
    case "CANCELLED":
    case "CUSTOMER_CANCELLED":
    case "COMPLETED":
    case "EXPIRED":
    case "LINK_EXPIRED":
      return "canceled"
    default:
      return status.toLowerCase()
  }
}

/**
 * Stable idempotency key from the event's payment/subscription id + timestamp
 * (CashfreeGateway::eventId): `<type>_<id>_<timestamp>`, or `<type>_<md5(timestamp)>`
 * when no id is present, or null when there is neither.
 */
export function cashfreeEventId(data: Json, timestamp: string): string | null {
  const d = obj(data.data)
  const details = obj(d.subscription_details)
  const type = str(data.type) || "event"
  const id =
    str(d.cf_payment_id) ||
    str(d.payment_id) ||
    str(details.cf_subscription_id) ||
    str(details.subscription_id) ||
    str(d.cf_subscription_id)

  if (!id) {
    return timestamp ? `${type}_${crypto.createHash("md5").update(timestamp).digest("hex")}` : null
  }
  return `${type}_${id}_${timestamp}`
}

export interface CashfreeSubscriptionRequestInput {
  user: Pick<User, "id" | "name" | "email"> & { phone?: string | null }
  plan: Pick<Plan, "id" | "name" | "currency_code">
  cycle: BillingCycle
  priceCents: number
  subscriptionId: string
  returnUrl: string
}

/** The POST /pg/subscriptions body CashfreeGateway::createCheckout sends (amounts in major units). */
export function buildCashfreeSubscriptionRequest(input: CashfreeSubscriptionRequestInput): Json {
  const { user, plan, cycle, priceCents, subscriptionId, returnUrl } = input
  const amount = Math.round(priceCents) / 100 // round($priceCents / 100, 2) — rupees (major units)
  const currency = (plan.currency_code || "INR").toUpperCase()
  const intervalType = cycle === "year" ? "YEAR" : "MONTH"
  const maxCycles = cycle === "year" ? 10 : 120

  return {
    subscription_id: subscriptionId,
    customer_details: {
      customer_id: `cust_${user.id}`,
      customer_name: user.name || `User ${user.id}`,
      customer_email: user.email,
      customer_phone: user.phone || "9999999999",
    },
    plan_details: {
      plan_name: limitStr(plan.name, 38),
      plan_type: "PERIODIC",
      plan_currency: currency,
      plan_amount: amount,
      plan_max_amount: amount,
      plan_max_cycles: maxCycles,
      plan_intervals: 1,
      plan_interval_type: intervalType,
    },
    authorization_details: {
      authorization_amount: amount,
      payment_methods: ["upi", "enach", "card"],
    },
    subscription_meta: {
      return_url: returnUrl,
      notification_channel: ["EMAIL"],
    },
    subscription_tags: {
      user_id: String(user.id),
      plan_id: String(plan.id),
      billing_cycle: cycle,
    },
  }
}

export class CashfreeGateway implements BillingGateway {
  readonly key = "cashfree" as const
  private clientId: string
  private clientSecret: string
  private sandbox: boolean
  private returnUrl: string

  constructor(creds: GatewayCredentials | null) {
    // BillingGatewayRegistry: publishable_key → x-client-id, secret_key → x-client-secret.
    this.clientId = creds?.creds.publishable_key || creds?.creds.client_id || ""
    this.clientSecret = creds?.creds.secret_key || creds?.creds.client_secret || ""
    this.sandbox = creds?.testMode ?? true
    // config/billing.php: CASHFREE_RETURN_URL, defaulting to the billing success URL.
    this.returnUrl = process.env.CASHFREE_RETURN_URL || SUCCESS_URL
  }

  static async create(): Promise<CashfreeGateway> {
    return new CashfreeGateway(await loadGatewayCredentials("cashfree"))
  }

  name(): string {
    return "Cashfree"
  }

  isConfigured(): boolean {
    return this.clientId !== "" && this.clientSecret !== ""
  }

  private baseUrl(): string {
    return this.sandbox ? "https://sandbox.cashfree.com/pg" : "https://api.cashfree.com/pg"
  }

  private headers(): Record<string, string> {
    return {
      "x-client-id": this.clientId,
      "x-client-secret": this.clientSecret,
      "x-api-version": API_VERSION,
      Accept: "application/json",
      "Content-Type": "application/json",
    }
  }

  async createCheckout(user: User, plan: Plan, cycle: BillingCycle): Promise<CheckoutResult> {
    if (!this.isConfigured()) return { error: "Cashfree is not configured." }
    const priceCents = priceCentsForCycle(plan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { error: "Plan has no price for this billing cycle." }
    }

    // 'sub_'.$user->id.'_'.Str::lower(Str::random(18))
    const subscriptionId = `sub_${user.id}_${randomLowerAlnum(18)}`
    // $user->phone ?? '9999999999' — the port's User model has no phone column, so the
    // fallback applies unless a phone is present on the row.
    const phone = (user as User & { phone?: unknown }).phone
    const body = buildCashfreeSubscriptionRequest({
      user: { id: user.id, name: user.name, email: user.email, phone: typeof phone === "string" ? phone : null },
      plan,
      cycle,
      priceCents,
      subscriptionId,
      returnUrl: this.returnUrl,
    })

    try {
      const res = await fetch(`${this.baseUrl()}/subscriptions`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify(body),
      })
      const json = (await res.json().catch(() => ({}))) as {
        subscription_session_id?: string
        message?: string
      }
      if (!res.ok) {
        console.error("[cashfree] create subscription failed:", { body: json, user_id: user.id })
        return { error: json.message ?? "Cashfree subscription creation failed." }
      }

      const sessionId = json.subscription_session_id
      if (!sessionId) return { error: "No subscription session in Cashfree response." }

      return {
        checkout: {
          provider: "cashfree",
          session_id: sessionId,
          mode: this.sandbox ? "sandbox" : "production",
        },
      }
    } catch (e) {
      return { error: (e as Error).message }
    }
  }

  async handleWebhook(req: Request): Promise<Response> {
    const payload = await req.text()
    const timestamp = req.headers.get("x-webhook-timestamp") ?? ""
    const signature = req.headers.get("x-webhook-signature") ?? ""

    // Secret configured → always enforced; a missing header is a 401, never a skip (G20).
    if (this.clientSecret) {
      if (!verifyCashfreeSignature(payload, timestamp, signature, this.clientSecret)) {
        console.warn("[cashfree-webhook] signature verification failed")
        return new Response("Invalid signature", { status: 401 })
      }
    } else if (process.env.NODE_ENV === "production") {
      console.warn("[cashfree-webhook] webhook secret not configured in production")
      return new Response("Webhook secret not configured", { status: 401 })
    }

    // json_decode($payload, true) ?: []
    let data: Json = {}
    try {
      data = obj(JSON.parse(payload || "{}"))
    } catch {
      data = {}
    }
    const type = str(data.type)
    const eventId = cashfreeEventId(data, timestamp)

    if (eventId && !(await isNewEvent("cashfree", eventId))) {
      return new Response("OK", { status: 200 })
    }
    await recordBillingEvent({
      gateway: "cashfree",
      eventId,
      eventType: type || "unknown",
      payload: data,
    })

    try {
      switch (type) {
        case "SUBSCRIPTION_STATUS_CHANGE":
          await this.handleStatusChange(data)
          break
        case "SUBSCRIPTION_PAYMENT_SUCCESS":
        case "SUBSCRIPTION_NEW_PAYMENT":
          await this.handlePaymentSuccess(data)
          break
        default:
          break
      }
    } catch (e) {
      console.error("[cashfree-webhook] handler failed:", { type, error: (e as Error).message })
      if (eventId) await releaseEvent("cashfree", eventId)
      return new Response("Handler error", { status: 500 })
    }

    return new Response("OK", { status: 200 })
  }

  /** CashfreeGateway::handleStatusChange */
  private async handleStatusChange(data: Json): Promise<void> {
    const sub = obj(obj(data.data).subscription_details)
    const subId = str(sub.subscription_id)
    if (!subId) return

    const status = mapCashfreeStatus(str(sub.subscription_status))

    if (status === "canceled") {
      await prisma.subscription.updateMany({
        where: { gateway: "cashfree", gateway_subscription_id: subId },
        data: { status: "canceled", ends_at: new Date() },
      })
      return
    }

    if (status === "active") {
      await this.upsertFromDetails(subId, sub)
      return
    }

    await prisma.subscription.updateMany({
      where: { gateway: "cashfree", gateway_subscription_id: subId },
      data: { status },
    })
  }

  /** CashfreeGateway::handlePaymentSuccess */
  private async handlePaymentSuccess(data: Json): Promise<void> {
    const d = obj(data.data)
    const details = obj(d.subscription_details)
    const paymentId = str(d.cf_payment_id) || str(d.payment_id)

    // Laravel resolves `cf_subscription_id ?? subscription_id ?? subscription_details.subscription_id`
    // and looks that single value up. The local row is keyed by OUR subscription_id
    // (createCheckout's `sub_<user>_<random>`), while cf_subscription_id is Cashfree's
    // numeric id, so we look up every id the event carries (merchant id first).
    const candidates = [
      str(d.subscription_id),
      str(details.subscription_id),
      str(d.cf_subscription_id),
    ].filter((id, i, all) => id !== "" && all.indexOf(id) === i)
    if (candidates.length === 0 || !paymentId) return

    let subscription: Subscription | null = await prisma.subscription.findFirst({
      where: { gateway: "cashfree", gateway_subscription_id: { in: candidates } },
    })
    if (!subscription) {
      subscription = await this.upsertFromDetails(candidates[0], { subscription_id: candidates[0] })
    }

    const [user, plan] = subscription
      ? await Promise.all([
          prisma.user.findUnique({ where: { id: subscription.user_id }, select: { id: true } }),
          prisma.plan.findUnique({
            where: { id: subscription.plan_id },
            select: { id: true, currency_code: true },
          }),
        ])
      : [null, null]

    // Computed BEFORE the transaction is recorded — a subscription with an earlier
    // paid transaction is renewing.
    const isRenewal = subscription ? await hasPaidTransaction("cashfree", subscription.id) : false

    const amount = Number(d.payment_amount ?? 0) || 0
    const amountCents = Math.round(amount * 100)
    const currency = (str(d.payment_currency) || plan?.currency_code || "INR").toUpperCase()

    // Deduped on (gateway, gateway_transaction_id); also generates the invoice PDF.
    const { created } = await recordTransaction({
      gateway: "cashfree",
      gatewayTransactionId: paymentId,
      userId: subscription?.user_id ?? null,
      subscriptionId: subscription?.id ?? null,
      amountCents,
      currencyCode: currency,
      status: "paid",
      payload: d,
    })
    if (!created) return

    if (isRenewal && subscription && user && plan) {
      await this.sync(subscription)
      const fresh = await prisma.subscription.findUnique({ where: { id: subscription.id } })
      await dispatchSubscriptionEvent("subscription.renewed", "cashfree", fresh ?? subscription, {
        amount_cents: amountCents,
        currency,
      })
    }
  }

  /**
   * Create/refresh the local subscription, resolving our metadata from
   * subscription_tags (CashfreeGateway::upsertSubscription).
   */
  private async upsertFromDetails(subId: string, subDetails: Json): Promise<Subscription | null> {
    let tags = obj(subDetails.subscription_tags)
    if (!("user_id" in tags)) {
      tags = await this.fetchTags(subId)
    }

    const userId = int(tags.user_id)
    const planId = int(tags.plan_id)
    const billingCycle = (str(tags.billing_cycle) || "month") as BillingCycle
    if (!userId || !planId) return null

    const nextCharge = subDetails.subscription_first_charge_time ?? subDetails.next_charge_date
    const renewsAt = parseCashfreeDate(nextCharge)

    const { subscription, created } = await upsertSubscription({
      gateway: "cashfree",
      gatewaySubscriptionId: subId,
      userId,
      planId,
      billingCycle,
      status: "active",
      startsAt: new Date(),
      endsAt: null,
      renewsAt,
    })

    let row = subscription
    if (!created && !renewsAt && subscription.renews_at) {
      // Laravel writes 'renews_at' => null when the event carries no charge time.
      row = await prisma.subscription.update({
        where: { id: subscription.id },
        data: { renews_at: null },
      })
    }

    if (created) {
      const [user, plan] = await Promise.all([
        prisma.user.findUnique({ where: { id: userId }, select: { id: true } }),
        prisma.plan.findUnique({ where: { id: planId }, select: { id: true } }),
      ])
      if (user && plan) {
        await dispatchSubscriptionEvent("subscription.started", "cashfree", row)
      }
    }

    return row
  }

  /** CashfreeGateway::fetchTags — GET /subscriptions/{id} → subscription_tags (best effort). */
  private async fetchTags(subId: string): Promise<Json> {
    try {
      const res = await fetch(`${this.baseUrl()}/subscriptions/${encodeURIComponent(subId)}`, {
        headers: this.headers(),
      })
      if (res.ok) {
        const json = obj(await res.json().catch(() => ({})))
        return obj(json.subscription_tags)
      }
    } catch (e) {
      console.warn("[cashfree] fetchTags failed:", { sub_id: subId, error: (e as Error).message })
    }
    return {}
  }

  /** POST /subscriptions/{id}/manage {action: CANCEL}; the local row flips only when Cashfree confirms. */
  async cancel(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "cashfree" || !this.isConfigured()) return false
    const gatewayId = subscription.gateway_subscription_id ?? ""

    const res = await fetch(`${this.baseUrl()}/subscriptions/${encodeURIComponent(gatewayId)}/manage`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ subscription_id: gatewayId, action: "CANCEL" }),
    })

    if (res.ok) {
      const updated = await prisma.subscription.update({
        where: { id: subscription.id },
        data: { status: "canceled", ends_at: new Date() },
      })
      await dispatchSubscriptionEvent("subscription.cancelled", "cashfree", updated)
      return true
    }

    console.error("[cashfree] cancel failed:", {
      subscription_id: subscription.id,
      body: await res.text().catch(() => ""),
    })
    return false
  }

  /** GET /subscriptions/{id} → status + next charge date (CashfreeGateway::sync). */
  async sync(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "cashfree" || !this.isConfigured()) return false

    const res = await fetch(
      `${this.baseUrl()}/subscriptions/${encodeURIComponent(subscription.gateway_subscription_id ?? "")}`,
      { headers: this.headers() }
    )
    if (!res.ok) return false

    const json = obj(await res.json().catch(() => ({})))
    const next = parseCashfreeDate(json.next_charge_date ?? json.subscription_first_charge_time)
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        status: mapCashfreeStatus(str(json.subscription_status) || subscription.status),
        renews_at: next ?? subscription.renews_at,
      },
    })
    return true
  }

  async changePlan(): Promise<OpResult> {
    // Cashfree plan changes require a new mandate; not supported in-place.
    return { ok: false, error: "Plan changes for Cashfree require cancelling and re-subscribing." }
  }

  /** POST /subscriptions/{subId}/refunds (CashfreeGateway::refund) — amount in major units. */
  async refund(transaction: PaymentTransaction, amountCents?: number | null): Promise<OpResult> {
    if (!this.isConfigured()) return { ok: false, error: "Cashfree is not configured." }

    const subscription = transaction.subscription_id
      ? await prisma.subscription.findUnique({ where: { id: transaction.subscription_id } })
      : null
    const subId = subscription?.gateway_subscription_id
    const paymentId = transaction.gateway_transaction_id
    if (!subId || !paymentId) {
      return { ok: false, error: "Missing subscription or payment ID for refund." }
    }

    const refundCents = amountCents ?? transaction.amount_cents
    const refundAmount = Math.round(refundCents) / 100 // round($cents / 100, 2)

    const res = await fetch(`${this.baseUrl()}/subscriptions/${encodeURIComponent(subId)}/refunds`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        subscription_id: subId,
        cf_payment_id: paymentId,
        refund_id: `rfnd_${transaction.id}_${Math.floor(Date.now() / 1000)}`,
        refund_amount: refundAmount,
        refund_speed: "STANDARD",
      }),
    })
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { message?: string }
      console.error("[cashfree] refund failed:", { transaction_id: transaction.id, response: json })
      return { ok: false, error: json.message ?? "Cashfree refund failed." }
    }

    await markTransactionRefunded(transaction.id, refundCents)
    return { ok: true, error: null }
  }

  async fulfillCheckoutSession(): Promise<OpResult> {
    return { ok: false, error: "Cashfree fulfillment is handled via webhook." }
  }
}

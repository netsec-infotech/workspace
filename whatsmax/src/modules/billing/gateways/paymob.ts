import type { PaymentTransaction, Plan, Subscription, User } from "@prisma/client"
import { prisma } from "@/lib/db"
import type { BillingCycle, BillingGateway, CheckoutResult, OpResult } from "../types"
import { loadGatewayCredentials, SUCCESS_URL, type GatewayCredentials } from "../config"
import {
  dispatchSubscriptionEvent,
  hasPaidTransaction,
  isNewEvent,
  markTransactionRefunded,
  mergeMetadata,
  priceCentsForCycle,
  recordBillingEvent,
  recordTransaction,
  releaseEvent,
  upsertSubscription,
} from "../shared"
import { hmacHex, safeEqual } from "../signatures"

const PAYMOB_BASE = "https://accept.paymob.com"

/**
 * Fields Paymob signs on a TRANSACTION callback, in the exact (alphabetical)
 * order they are concatenated (PaymobGateway::HMAC_FIELDS).
 */
export const PAYMOB_TRANSACTION_HMAC_FIELDS = [
  "amount_cents",
  "created_at",
  "currency",
  "error_occured",
  "has_parent_transaction",
  "id",
  "integration_id",
  "is_3d_secure",
  "is_auth",
  "is_capture",
  "is_refunded",
  "is_standalone_payment",
  "is_voided",
  "order.id",
  "owner",
  "pending",
  "source_data.pan",
  "source_data.sub_type",
  "source_data.type",
  "success",
] as const

/**
 * Fields Paymob signs on a TOKEN (saved-card) callback — Paymob's documented
 * list for the card-token HMAC. Laravel never verifies (or handles) TOKEN
 * callbacks; see handleWebhook for why the port does.
 */
export const PAYMOB_TOKEN_HMAC_FIELDS = [
  "card_subtype",
  "created_at",
  "email",
  "id",
  "masked_pan",
  "merchant_id",
  "order_id",
  "token",
] as const

/** Laravel `data_get($obj, 'a.b', '')` — dotted path lookup, missing → "". */
function dataGet(obj: Record<string, unknown>, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object" && !Array.isArray(acc)) {
      return (acc as Record<string, unknown>)[key]
    }
    return undefined
  }, obj)
}

/**
 * The exact string Paymob signs: the listed fields' values concatenated in
 * order, booleans rendered as "true"/"false", missing/null as "" (mirrors
 * PaymobGateway::verifyHmac's loop).
 *
 * Example: `{ amount_cents: 100, success: true, order: { id: 7 } }` with the
 * default fields → `"100"` + "" × 12 + `"7"` + "" × 5 + `"true"` = "1007true".
 */
export function paymobHmacString(
  obj: Record<string, unknown>,
  fields: readonly string[] = PAYMOB_TRANSACTION_HMAC_FIELDS
): string {
  let str = ""
  for (const field of fields) {
    const value = dataGet(obj, field)
    if (value === true || value === "true") str += "true"
    else if (value === false || value === "false") str += "false"
    else if (value === undefined || value === null) str += ""
    else str += String(value)
  }
  return str
}

/**
 * HMAC-SHA512 over paymobHmacString(), hex, compared in constant time against the
 * lower-cased `hmac` query parameter (PaymobGateway::verifyHmac). Empty secret or
 * empty received hmac → false — never a skip.
 */
export function verifyPaymobHmac(
  obj: Record<string, unknown>,
  receivedHmac: string | null | undefined,
  secret: string,
  fields: readonly string[] = PAYMOB_TRANSACTION_HMAC_FIELDS
): boolean {
  if (!secret || !receivedHmac) return false
  const expected = hmacHex("sha512", secret, paymobHmacString(obj, fields))
  return safeEqual(expected, receivedHmac.toLowerCase())
}

/**
 * chargeRecurring registers each renewal order as `renewal_{subscriptionId}_{unix}`
 * (PaymobGateway::chargeRecurring). Returns the local subscription id, or null
 * for an initial checkout order (`sub_{userId}_{unix}`) / anything else.
 *
 * Example: "renewal_42_1758150000" → 42; "sub_7_1758150000" → null.
 */
export function parsePaymobRenewalSubscriptionId(
  merchantOrderId: string | null | undefined
): number | null {
  const m = /^renewal_(\d+)_\d+$/.exec(String(merchantOrderId ?? ""))
  return m ? Number(m[1]) : null
}

/** PHP `(bool)` on a JSON-decoded flag (Paymob sends real booleans in JSON callbacks). */
function flag(v: unknown): boolean {
  return v === true || v === "true" || v === 1 || v === "1"
}

interface PaymobTransactionObj extends Record<string, unknown> {
  id?: number | string
  success?: boolean | string
  pending?: boolean | string
  is_voided?: boolean | string
  is_refunded?: boolean | string
  amount_cents?: number | string
  currency?: string
  token?: string
  order?: { id?: number | string; merchant_order_id?: string }
  payment_key_claims?: {
    user_metadata?: Record<string, string>
    extra?: Record<string, string>
  }
}

interface PaymobTokenObj extends Record<string, unknown> {
  id?: number | string
  token?: string
  order_id?: number | string
  masked_pan?: string
}

interface PaymobCallback {
  type?: string
  obj?: Record<string, unknown>
}

/**
 * Paymob recurring billing via card tokenization (merchant-initiated
 * transactions) — port of PaymobGateway.
 *
 * Flow:
 *   1. Authenticate against Paymob API to get a short-lived auth token.
 *   2. Register an order → obtain an order ID.
 *   3. Request a payment key for that order.
 *   4. Redirect the customer to the hosted iframe using the payment key.
 *   5. On the first successful payment the TRANSACTION callback activates the
 *      subscription keyed `paymob_order_{orderId}` and stores currency /
 *      order_id / integration_id (+ card_token when present) in gateway_metadata.
 *   6. Renewals: the billing-charge-recurring scheduler calls chargeRecurring()
 *      for each Paymob subscription whose renews_at has passed and charges the
 *      saved card token off-session.
 *
 * Webhook verification: HMAC-SHA512 over a fixed field list (see
 * PAYMOB_TRANSACTION_HMAC_FIELDS), keyed by the HMAC secret, sent in the
 * `hmac` query parameter. Amounts are in the smallest currency subunit.
 */
export class PaymobGateway implements BillingGateway {
  readonly key = "paymob" as const
  private apiKey: string
  private hmacSecret: string
  private integrationId: number
  private iframeId: string

  constructor(creds: GatewayCredentials | null) {
    this.apiKey = creds?.creds.secret_key ?? ""
    this.hmacSecret = creds?.creds.webhook_secret ?? ""
    this.integrationId = Number(creds?.creds.publishable_key ?? creds?.creds.integration_id ?? 0)
    this.iframeId = creds?.creds.iframe_id ?? ""
  }

  static async create(): Promise<PaymobGateway> {
    return new PaymobGateway(await loadGatewayCredentials("paymob"))
  }

  name(): string {
    return "Paymob"
  }

  isConfigured(): boolean {
    return this.apiKey !== "" && this.integrationId > 0
  }

  /** Http::acceptJson()->asJson() */
  private headers(): Record<string, string> {
    return { Accept: "application/json", "Content-Type": "application/json" }
  }

  /** Step 1: authenticate and return a short-lived auth token (PaymobGateway::authToken). */
  private async authToken(): Promise<string | null> {
    const res = await fetch(`${PAYMOB_BASE}/api/auth/tokens`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ api_key: this.apiKey }),
    })
    const json = (await res.json().catch(() => ({}))) as { token?: string }
    if (!res.ok) {
      console.error("[paymob] auth failed:", json)
      return null
    }
    return json.token ?? null
  }

  /** explode(' ', trim($name), 2) → [first, rest ?? 'N/A'] */
  private static nameParts(name: string | null | undefined): [string, string] {
    const trimmed = (name ?? "Customer").trim()
    const idx = trimmed.indexOf(" ")
    if (idx === -1) return [trimmed, "N/A"]
    return [trimmed.slice(0, idx), trimmed.slice(idx + 1)]
  }

  private static billingData(name: string | null | undefined, email: string | null | undefined) {
    const [first, last] = PaymobGateway.nameParts(name)
    return {
      first_name: first,
      last_name: last,
      email: email ?? "NA",
      phone_number: "NA",
      apartment: "NA",
      floor: "NA",
      street: "NA",
      building: "NA",
      shipping_method: "NA",
      postal_code: "NA",
      city: "NA",
      country: "NA",
      state: "NA",
    }
  }

  async createCheckout(user: User, plan: Plan, cycle: BillingCycle): Promise<CheckoutResult> {
    if (!this.isConfigured()) return { error: "Paymob is not configured." }

    const priceCents = priceCentsForCycle(plan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { error: "Plan has no price for this billing cycle." }
    }
    const currency = (plan.currency_code || "EGP").toUpperCase()

    try {
      // 1) Auth token.
      const authToken = await this.authToken()
      if (!authToken) return { error: "Paymob authentication failed." }

      // 2) Register order (PaymobGateway::createCheckout step 2).
      const orderRes = await fetch(`${PAYMOB_BASE}/api/ecommerce/orders`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({
          auth_token: authToken,
          delivery_needed: false,
          amount_cents: String(priceCents),
          currency,
          merchant_order_id: `sub_${user.id}_${Math.floor(Date.now() / 1000)}`,
          items: [
            {
              name: `${plan.name} (${cycle})`,
              amount_cents: String(priceCents),
              description: `${plan.name} subscription`,
              quantity: 1,
            },
          ],
        }),
      })
      const order = (await orderRes.json().catch(() => ({}))) as { id?: number; message?: string }
      if (!orderRes.ok) {
        console.error("[paymob] create order failed:", order, "user_id:", user.id)
        return { error: order.message ?? "Paymob order creation failed." }
      }
      const orderId = order.id
      if (!orderId) return { error: "No order ID in Paymob response." }

      // 3) Request payment key (step 3). The user/plan/cycle claims travel in
      // `user_metadata` exactly as Laravel sends them, and ALSO in `extra`, the
      // field Paymob documents as echoed back under payment_key_claims.extra —
      // handleTransaction reads whichever comes back.
      const claims = { user_id: String(user.id), plan_id: String(plan.id), billing_cycle: cycle }
      const pkRes = await fetch(`${PAYMOB_BASE}/api/acceptance/payment_keys`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({
          auth_token: authToken,
          amount_cents: String(priceCents),
          expiration: 3600,
          order_id: orderId,
          currency,
          integration_id: this.integrationId,
          billing_data: PaymobGateway.billingData(user.name, user.email),
          lock_order_when_paid: true,
          redirection_url: SUCCESS_URL,
          user_metadata: claims,
          extra: claims,
        }),
      })
      const pk = (await pkRes.json().catch(() => ({}))) as { token?: string; message?: string }
      if (!pkRes.ok) {
        console.error("[paymob] payment key failed:", pk, "user_id:", user.id)
        return { error: pk.message ?? "Paymob payment key request failed." }
      }
      if (!pk.token) return { error: "No payment token in Paymob response." }

      // 4) Hosted checkout URL.
      return { url: `${PAYMOB_BASE}/api/acceptance/iframes/${this.iframeId}?payment_token=${pk.token}` }
    } catch (e) {
      return { error: (e as Error).message }
    }
  }

  async handleWebhook(req: Request): Promise<Response> {
    const payload = await req.text()
    let data: PaymobCallback = {}
    try {
      data = (JSON.parse(payload || "{}") as PaymobCallback) ?? {}
    } catch {
      data = {}
    }
    const type = data.type ?? ""
    const obj = data.obj ?? {}
    // Paymob sends the HMAC in the `hmac` query string parameter.
    const receivedHmac = new URL(req.url).searchParams.get("hmac") ?? ""

    // Paymob delivers the saved-card token in a separate TOKEN callback, not
    // inside the TRANSACTION object Laravel reads `token` from — so without
    // this branch the scheduler could never charge a renewal. Same signature
    // policy as TRANSACTION, over Paymob's token field list.
    if (type === "TOKEN") {
      const rejected = this.rejectUnlessSigned(obj, receivedHmac, PAYMOB_TOKEN_HMAC_FIELDS)
      if (rejected) return rejected
      await recordBillingEvent({ gateway: "paymob", eventType: "TOKEN", payload: data })
      try {
        await this.handleToken(obj as PaymobTokenObj)
      } catch (e) {
        console.error("[paymob-webhook] token handler failed:", (e as Error).message)
        return new Response("Handler error", { status: 500 })
      }
      return new Response("OK", { status: 200 })
    }

    // Only process transaction notifications (PaymobGateway::handleWebhook).
    if (type !== "TRANSACTION") return new Response("OK", { status: 200 })

    const txId = String(obj.id ?? "")

    const rejected = this.rejectUnlessSigned(obj, receivedHmac, PAYMOB_TRANSACTION_HMAC_FIELDS)
    if (rejected) return rejected

    // Idempotency key is the bare transaction id, as in Laravel.
    if (txId && !(await isNewEvent("paymob", txId))) {
      return new Response("OK", { status: 200 })
    }
    await recordBillingEvent({ gateway: "paymob", eventId: txId || null, eventType: type, payload: data })

    try {
      await this.handleTransaction(obj as PaymobTransactionObj)
    } catch (e) {
      console.error("[paymob-webhook] handler failed:", txId, (e as Error).message)
      if (txId) await releaseEvent("paymob", txId)
      return new Response("Handler error", { status: 500 })
    }
    return new Response("OK", { status: 200 })
  }

  /**
   * Signature policy (PaymobGateway::handleWebhook): with a secret configured the
   * HMAC is always verified — a missing `hmac` is a 401 in every environment.
   * With no secret, production rejects and non-production accepts unsigned.
   */
  private rejectUnlessSigned(
    obj: Record<string, unknown>,
    receivedHmac: string,
    fields: readonly string[]
  ): Response | null {
    if (this.hmacSecret === "" && process.env.NODE_ENV === "production") {
      console.warn("[paymob-webhook] HMAC secret not configured in production — rejecting request")
      return new Response("HMAC secret not configured", { status: 401 })
    }
    if (this.hmacSecret !== "" && !verifyPaymobHmac(obj, receivedHmac, this.hmacSecret, fields)) {
      console.warn("[paymob-webhook] HMAC verification failed")
      return new Response("Invalid signature", { status: 401 })
    }
    return null
  }

  /** PaymobGateway::handleTransaction. */
  private async handleTransaction(obj: PaymobTransactionObj): Promise<void> {
    const success = flag(obj.success)
    const isVoided = flag(obj.is_voided)
    const isRefunded = flag(obj.is_refunded)
    const txId = String(obj.id ?? "")
    const token = typeof obj.token === "string" && obj.token !== "" ? obj.token : null
    const orderId = String(obj.order?.id ?? "")

    if (!success || isVoided || isRefunded || !txId) return

    const amountCents = Number(obj.amount_cents ?? 0)
    const currency = String(obj.currency ?? "EGP").toUpperCase()

    // A renewal charge made by chargeRecurring() comes back as its own
    // TRANSACTION callback for a NEW order. It must never create a second
    // Subscription row or fire "started": resolve the local subscription from the
    // `renewal_{id}_{ts}` merchant_order_id and only record the payment.
    const renewalSubId = parsePaymobRenewalSubscriptionId(obj.order?.merchant_order_id)
    if (renewalSubId !== null) {
      const subscription = await prisma.subscription.findFirst({
        where: { id: renewalSubId, gateway: "paymob" },
      })
      if (!subscription) {
        console.warn("[paymob] renewal transaction for unknown subscription:", renewalSubId, txId)
        return
      }
      await this.recordRenewalPayment(subscription, txId, amountCents, currency, obj)
      return
    }

    // Recover user/plan from the payment key claims.
    const claims = obj.payment_key_claims ?? {}
    const userMetadata = claims.user_metadata ?? claims.extra ?? {}
    const userId = Number(userMetadata.user_id ?? 0)
    const planId = Number(userMetadata.plan_id ?? 0)
    const billingCycle: BillingCycle = userMetadata.billing_cycle === "year" ? "year" : "month"

    if (!userId || !planId) {
      console.warn("[paymob] webhook: missing user_id/plan_id in user_metadata:", txId)
      return
    }

    // Upsert subscription — the order id is the stable subscription identifier.
    const subRefId = `paymob_order_${orderId}`
    const meta: Record<string, unknown> = {
      currency,
      order_id: orderId,
      integration_id: this.integrationId,
    }
    if (token) meta.card_token = token

    // Laravel's updateOrCreate replaces gateway_metadata wholesale (which would
    // drop a previously saved card_token); upsertSubscription merges instead and
    // covers Laravel's "merge token if it arrived on a later webhook" step.
    const { subscription, created } = await upsertSubscription({
      gateway: "paymob",
      gatewaySubscriptionId: subRefId,
      userId,
      planId,
      billingCycle,
      status: "active",
      startsAt: new Date(),
      endsAt: null,
      renewsAt: nextRenewal(billingCycle),
      metadata: meta,
    })

    const isRenewal = !created || (await hasPaidTransaction("paymob", subscription.id))

    const { created: txCreated } = await recordTransaction({
      gateway: "paymob",
      gatewayTransactionId: txId,
      userId,
      subscriptionId: subscription.id,
      amountCents,
      currencyCode: currency,
      status: "paid",
      payload: obj,
    })
    if (!txCreated) return // already recorded

    if (created) {
      await dispatchSubscriptionEvent("subscription.started", "paymob", subscription)
    } else if (isRenewal) {
      const fresh = await prisma.subscription.findUnique({ where: { id: subscription.id } })
      await dispatchSubscriptionEvent("subscription.renewed", "paymob", fresh ?? subscription, {
        amount_cents: amountCents,
        currency,
      })
    }
  }

  /**
   * Persist the card token from a TOKEN callback onto the subscription of the
   * order it was saved for, only when none is stored yet (same "merge if empty"
   * rule as Laravel's later-webhook token merge).
   */
  private async handleToken(obj: PaymobTokenObj): Promise<void> {
    const token = typeof obj.token === "string" ? obj.token : ""
    const orderId = String(obj.order_id ?? "")
    if (!token || !orderId) return

    const subscription = await prisma.subscription.findFirst({
      where: { gateway: "paymob", gateway_subscription_id: `paymob_order_${orderId}` },
    })
    if (!subscription) {
      console.warn("[paymob] TOKEN callback for unknown order — card token not stored:", orderId)
      return
    }
    const meta = (subscription.gateway_metadata ?? {}) as Record<string, unknown>
    if (meta.card_token) return

    await prisma.subscription.update({
      where: { id: subscription.id },
      data: { gateway_metadata: mergeMetadata(subscription.gateway_metadata, { card_token: token }) },
    })
  }

  /**
   * Record a renewal payment exactly once. The first actor to insert the row
   * (chargeRecurring's synchronous response or the TRANSACTION callback)
   * advances renews_at and fires subscription.renewed; the unique
   * (gateway, gateway_transaction_id) index makes that idempotent.
   */
  private async recordRenewalPayment(
    subscription: Subscription,
    txId: string,
    amountCents: number,
    currency: string,
    payload: unknown
  ): Promise<void> {
    const { created } = await recordTransaction({
      gateway: "paymob",
      gatewayTransactionId: txId,
      userId: subscription.user_id,
      subscriptionId: subscription.id,
      amountCents,
      currencyCode: currency,
      status: "paid",
      payload,
    })
    if (!created) return

    const cycle: BillingCycle = subscription.billing_cycle === "year" ? "year" : "month"
    const updated = await prisma.subscription.update({
      where: { id: subscription.id },
      data: { renews_at: nextRenewal(cycle) },
    })
    await dispatchSubscriptionEvent("subscription.renewed", "paymob", updated, {
      amount_cents: amountCents,
      currency,
    })
  }

  /**
   * Charge the saved card token off-session (merchant-initiated renewal).
   * Called by the billing-charge-recurring scheduler. Port of
   * PaymobGateway::chargeRecurring.
   */
  async chargeRecurring(subscription: Subscription): Promise<OpResult> {
    if (!this.isConfigured()) return { ok: false, error: "Paymob is not configured." }

    const meta = (subscription.gateway_metadata ?? {}) as Record<string, unknown>
    const cardToken = typeof meta.card_token === "string" ? meta.card_token : ""
    const currency = typeof meta.currency === "string" && meta.currency ? meta.currency : "EGP"

    if (!cardToken) return { ok: false, error: "No saved card token for recurring charge." }

    const plan = await prisma.plan.findUnique({ where: { id: subscription.plan_id } })
    if (!plan) return { ok: false, error: "Plan not found." }

    const cycle: BillingCycle = subscription.billing_cycle === "year" ? "year" : "month"
    const priceCents = priceCentsForCycle(plan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { ok: false, error: "Plan has no price for this billing cycle." }
    }

    // Auth.
    const authToken = await this.authToken()
    if (!authToken) return { ok: false, error: "Paymob auth failed." }

    // Register a new order for this renewal.
    const user = await prisma.user.findUnique({ where: { id: subscription.user_id } })
    const orderRes = await fetch(`${PAYMOB_BASE}/api/ecommerce/orders`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        auth_token: authToken,
        delivery_needed: false,
        amount_cents: String(priceCents),
        currency,
        merchant_order_id: `renewal_${subscription.id}_${Math.floor(Date.now() / 1000)}`,
        items: [],
      }),
    })
    if (!orderRes.ok) return { ok: false, error: "Paymob order creation for renewal failed." }
    const order = (await orderRes.json().catch(() => ({}))) as { id?: number }
    const orderId = order.id

    // Request payment key with the saved token.
    const pkRes = await fetch(`${PAYMOB_BASE}/api/acceptance/payment_keys`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        auth_token: authToken,
        amount_cents: String(priceCents),
        expiration: 3600,
        order_id: orderId,
        currency,
        integration_id: this.integrationId,
        token: cardToken,
        billing_data: PaymobGateway.billingData(user?.name, user?.email),
        user_metadata: {
          user_id: String(subscription.user_id),
          plan_id: String(subscription.plan_id),
          billing_cycle: subscription.billing_cycle,
        },
      }),
    })
    if (!pkRes.ok) return { ok: false, error: "Paymob payment key for renewal failed." }
    const pk = (await pkRes.json().catch(() => ({}))) as { token?: string }
    if (!pk.token) return { ok: false, error: "No payment token in Paymob renewal response." }

    // Execute the MIT charge (pay with saved token, no 3DS).
    const chargeRes = await fetch(`${PAYMOB_BASE}/api/acceptance/payments/pay`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        source: { identifier: cardToken, subtype: "TOKEN" },
        payment_token: pk.token,
      }),
    })
    const chargeJson = (await chargeRes.json().catch(() => ({}))) as {
      id?: number | string
      success?: boolean | string
      amount_cents?: number | string
      message?: string
    }
    if (!chargeRes.ok || !flag(chargeJson.success)) {
      console.error("[paymob] MIT charge failed:", "subscription_id:", subscription.id, chargeJson)
      return { ok: false, error: chargeJson.message ?? "Paymob recurring charge failed." }
    }

    const txId = String(chargeJson.id ?? "")
    const amountCents = Number(chargeJson.amount_cents ?? priceCents)

    // Laravel returns early when the transaction row already exists (the
    // callback got there first); recordRenewalPayment dedupes on the same key
    // and only the creating actor advances renews_at / fires renewed.
    await this.recordRenewalPayment(
      subscription,
      txId || `paymob_renewal_order_${orderId ?? ""}`,
      amountCents,
      currency,
      chargeJson
    )
    return { ok: true, error: null }
  }

  async cancel(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "paymob") return false

    // Paymob MIT has no server-side subscription object to cancel; just stop
    // scheduling (PaymobGateway::cancel).
    const wasLive = subscription.status !== "canceled"
    const updated = await prisma.subscription.update({
      where: { id: subscription.id },
      data: { status: "canceled", ends_at: new Date() },
    })
    // Laravel only dispatches SubscriptionCancelled from Stripe; the port sends
    // the cancellation mail from every gateway (guarded so it fires once).
    if (wasLive) await dispatchSubscriptionEvent("subscription.cancelled", "paymob", updated)
    return true
  }

  async sync(subscription: Subscription): Promise<boolean> {
    // No server-side subscription object to sync for the MIT pattern
    // (PaymobGateway::sync returns `gateway === 'paymob'`).
    return subscription.gateway === "paymob"
  }

  async changePlan(
    subscription: Subscription,
    newPlan: Plan,
    cycle: BillingCycle
  ): Promise<OpResult> {
    // Apply on next cycle; chargeRecurring reads the live plan price
    // (PaymobGateway::changePlan).
    const updated = await prisma.subscription.update({
      where: { id: subscription.id },
      data: { plan_id: newPlan.id, billing_cycle: cycle },
    })
    if (subscription.plan_id !== newPlan.id) {
      await dispatchSubscriptionEvent("plan.changed", "paymob", updated, {
        old_plan_id: subscription.plan_id,
        new_plan_id: newPlan.id,
      })
    }
    return { ok: true, error: null, subscription: updated }
  }

  async fulfillCheckoutSession(): Promise<OpResult> {
    return { ok: false, error: "Paymob fulfillment is handled via webhook." }
  }

  async refund(transaction: PaymentTransaction, amountCents?: number | null): Promise<OpResult> {
    if (!this.isConfigured()) return { ok: false, error: "Paymob is not configured." }

    const txId = transaction.gateway_transaction_id
    if (!txId) return { ok: false, error: "No gateway transaction ID for refund." }

    const authToken = await this.authToken()
    if (!authToken) return { ok: false, error: "Paymob auth failed for refund." }

    const cents = amountCents ?? transaction.amount_cents

    const res = await fetch(`${PAYMOB_BASE}/api/acceptance/void_refund/refund`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ auth_token: authToken, transaction_id: txId, amount_cents: cents }),
    })
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { message?: string }
      console.error("[paymob] refund failed:", "transaction_id:", transaction.id, json)
      return { ok: false, error: json.message ?? "Paymob refund failed." }
    }

    await markTransactionRefunded(transaction.id, cents)
    return { ok: true, error: null }
  }
}

/** now()->addYear() / now()->addMonth() */
function nextRenewal(cycle: BillingCycle): Date {
  return addMonths(new Date(), cycle === "year" ? 12 : 1)
}

/** Add N calendar months, mirroring Carbon's addMonth/addYear. */
function addMonths(date: Date, months: number): Date {
  const d = new Date(date)
  d.setMonth(d.getMonth() + months)
  return d
}

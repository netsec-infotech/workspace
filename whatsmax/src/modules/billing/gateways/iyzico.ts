import { createHash, createHmac, randomBytes } from "node:crypto"
import type { PaymentTransaction, Plan, Subscription, User } from "@prisma/client"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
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

/**
 * iyzico recurring billing via the Subscription API (Turkey).
 *
 * Flow:
 *   1. A price can't be attached to a checkout on the fly — every subscription
 *      must point at a pre-created pricing plan, which lives under a product.
 *      Both are immutable, so `iyzico_pricing_plans` fingerprints (plan, cycle,
 *      price, currency, mode) and reuses the reference codes. One product per
 *      mode holds every plan, because upgrades only work within a single product.
 *   2. `checkoutform/initialize` returns embedded form HTML — there is no hosted
 *      page to redirect to, unlike every other gateway here. We persist the
 *      markup in `iyzico_checkout_sessions` and serve it from our own route; that
 *      row is also the only link from the callback token back to the user and
 *      plan, since iyzico echoes no metadata.
 *   3. The customer's browser posts the token to `callbackUrl`, which fulfils the
 *      subscription. Renewals then arrive as `subscription.order.success`
 *      webhooks.
 *
 * Auth (IYZWSv2): signature = hex(hmac_sha256(randomKey + uriPath + jsonBody,
 * secretKey)), sent as base64("apiKey:…&randomKey:…&signature:…"). The uriPath
 * excludes host and query string. The signed JSON and the transmitted body must
 * be byte-identical, so every request encodes once and reuses that string.
 *
 * Errors are reported in the body (`status: "failure"`) and not reliably by HTTP
 * status, so success means 2xx *and* `status === "success"`.
 */

const CLIENT_VERSION = "whatsmax-next-1.0"

/** iyzico rejects any other currency on a subscription pricing plan. */
const SUPPORTED_CURRENCIES = ["TRY", "USD", "EUR"]

const HTTP_TIMEOUT_MS = 30_000

interface IyzicoResponse {
  status?: string
  errorMessage?: string
  token?: string
  checkoutFormContent?: string
  tokenExpireTime?: number
  data?: Record<string, unknown>
  itemTransactions?: Array<Record<string, unknown>>
}

interface IyzicoOrder {
  referenceCode?: string
  orderStatus?: string
  price?: number | string
  currencyCode?: string
  endPeriod?: number | string
  paymentAttempts?: Array<{ paymentStatus?: string; paymentId?: string | number }>
}

export class IyzicoGateway implements BillingGateway {
  readonly key = "iyzico" as const
  private apiKey: string
  private secretKey: string
  private merchantId: string
  private testMode: boolean

  constructor(creds: GatewayCredentials | null) {
    this.apiKey = creds?.creds.api_key ?? creds?.creds.publishable_key ?? ""
    this.secretKey = creds?.creds.secret_key ?? ""
    this.merchantId = creds?.creds.merchant_id ?? ""
    this.testMode = creds?.testMode ?? true
  }

  static async create(): Promise<IyzicoGateway> {
    return new IyzicoGateway(await loadGatewayCredentials("iyzico"))
  }

  name(): string {
    return "iyzico"
  }

  isConfigured(): boolean {
    return this.apiKey !== "" && this.secretKey !== ""
  }

  private baseUrl(): string {
    return this.testMode ? "https://sandbox-api.iyzipay.com" : "https://api.iyzipay.com"
  }

  private mode(): "test" | "live" {
    return this.testMode ? "test" : "live"
  }

  private appUrl(): string {
    return (env.appUrl || "http://localhost:3000").replace(/\/$/, "")
  }

  private callbackUrl(): string {
    return `${this.appUrl()}/billing/iyzico/callback`
  }

  /**
   * Signed request. `path` must be the URI path only — no host, no query string —
   * because that is exactly what the signature covers.
   */
  private async send(
    method: string,
    path: string,
    body?: Record<string, unknown>
  ): Promise<{ res: Response; json: IyzicoResponse }> {
    // Encode once: the bytes we sign have to be the bytes we send.
    const json = body === undefined ? null : JSON.stringify(body)
    const random = randomBytes(12).toString("hex")
    const signature = createHmac("sha256", this.secretKey)
      .update(random + path + (json ?? ""))
      .digest("hex")
    const auth = Buffer.from(
      `apiKey:${this.apiKey}&randomKey:${random}&signature:${signature}`
    ).toString("base64")

    const headers: Record<string, string> = {
      Authorization: `IYZWSv2 ${auth}`,
      "x-iyzi-rnd": random,
      "x-iyzi-client-version": CLIENT_VERSION,
      Accept: "application/json",
    }
    if (json !== null) headers["Content-Type"] = "application/json"

    const res = await fetch(`${this.baseUrl()}${path}`, {
      method,
      headers,
      body: json ?? undefined,
      signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
    })

    let parsed: IyzicoResponse = {}
    try {
      parsed = (await res.json()) as IyzicoResponse
    } catch {
      parsed = {}
    }
    return { res, json: parsed }
  }

  /** iyzico signals failure in the body, so a 200 alone proves nothing. */
  private isOk(res: Response, json: IyzicoResponse): boolean {
    return res.ok && json.status === "success"
  }

  private errorOf(json: IyzicoResponse, fallback: string): string {
    return typeof json.errorMessage === "string" && json.errorMessage !== ""
      ? json.errorMessage
      : fallback
  }

  private price(cents: number): string {
    return (cents / 100).toFixed(2)
  }

  // ─── Product & pricing plan provisioning ──────────────────────────────────

  /**
   * Every pricing plan hangs off one product per mode — iyzico refuses to upgrade
   * a subscription onto a plan belonging to a different product.
   */
  private async resolveProductReference(): Promise<string | null> {
    const existing = await prisma.iyzicoPricingPlan.findFirst({
      where: { mode: this.mode() },
      select: { product_reference_code: true },
      orderBy: { id: "asc" },
    })
    if (existing) return existing.product_reference_code

    const appName = env.appName || "App"
    const { res, json } = await this.send("POST", "/v2/subscription/products", {
      locale: "en",
      name: `${appName} Subscriptions`.slice(0, 60),
      description: `Recurring plans for ${appName}.`,
    })

    if (!this.isOk(res, json)) {
      console.error("[iyzico] create product failed:", json)
      return null
    }
    const reference = (json.data?.referenceCode as string | undefined) ?? null
    return reference || null
  }

  /**
   * Reference code for the pricing plan matching this plan/cycle/price, creating
   * it on first use. Any price or currency change fingerprints differently and
   * provisions a new plan, which is what iyzico requires — existing subscriptions
   * keep billing the old one.
   */
  private async resolvePricingPlanReference(
    plan: Plan,
    cycle: BillingCycle,
    priceCents: number,
    currency: string
  ): Promise<string | null> {
    const fingerprint = createHash("sha256")
      .update([this.mode(), plan.id, cycle, priceCents, currency].join("|"))
      .digest("hex")

    const existing = await prisma.iyzicoPricingPlan.findUnique({
      where: { fingerprint },
      select: { pricing_plan_reference_code: true },
    })
    if (existing) return existing.pricing_plan_reference_code

    const productReference = await this.resolveProductReference()
    if (!productReference) return null

    const body: Record<string, unknown> = {
      locale: "en",
      conversationId: String(plan.id),
      productReferenceCode: productReference,
      // iyzico does not enforce name uniqueness; the fingerprint suffix keeps
      // plans distinguishable in the dashboard after a price change.
      name: `${plan.name.slice(0, 40)} · ${cycle.toUpperCase()} · ${fingerprint.slice(0, 8)}`,
      price: this.price(priceCents),
      currencyCode: currency,
      paymentInterval: cycle === "year" ? "YEARLY" : "MONTHLY",
      paymentIntervalCount: 1,
      planPaymentType: "RECURRING",
    }
    if ((plan.trial_days ?? 0) > 0) body.trialPeriodDays = plan.trial_days

    const { res, json } = await this.send(
      "POST",
      `/v2/subscription/products/${productReference}/pricing-plans`,
      body
    )
    if (!this.isOk(res, json)) {
      console.error("[iyzico] create pricing plan failed:", json, "plan:", plan.id)
      return null
    }

    const reference = (json.data?.referenceCode as string | undefined) ?? null
    if (!reference) return null

    try {
      await prisma.iyzicoPricingPlan.create({
        data: {
          plan_id: plan.id,
          billing_cycle: cycle,
          mode: this.mode(),
          fingerprint,
          product_reference_code: productReference,
          pricing_plan_reference_code: reference,
        },
      })
    } catch {
      /* a concurrent checkout won the insert — the stored code is authoritative */
    }

    const stored = await prisma.iyzicoPricingPlan.findUnique({
      where: { fingerprint },
      select: { pricing_plan_reference_code: true },
    })
    return stored?.pricing_plan_reference_code ?? reference
  }

  // ─── Checkout ─────────────────────────────────────────────────────────────

  /**
   * iyzico demands a full Turkish-format customer profile. The app stores no
   * phone number or national ID, so those fall back to configured placeholders —
   * a live TR account will reject them, hence the env knobs.
   */
  private customerPayload(user: User): Record<string, unknown> {
    const e = (k: string, fallback: string) => process.env[k] || fallback
    const fullName = (user.name ?? "").trim() || `User ${user.id}`
    const parts = fullName.split(/\s+/)
    const first = parts.shift() || fullName
    const last = parts.length ? parts.join(" ") : first

    const address: Record<string, unknown> = {
      contactName: fullName,
      city: e("IYZICO_CUSTOMER_CITY", "Istanbul"),
      country: e("IYZICO_CUSTOMER_COUNTRY", "Turkey"),
      address: e("IYZICO_CUSTOMER_ADDRESS", "Not collected"),
    }
    if (process.env.IYZICO_CUSTOMER_ZIP_CODE) {
      address.zipCode = process.env.IYZICO_CUSTOMER_ZIP_CODE
    }

    return {
      name: first,
      surname: last,
      identityNumber: e("IYZICO_CUSTOMER_IDENTITY_NUMBER", "11111111111"),
      email: user.email || `user${user.id}@placeholder.invalid`,
      gsmNumber: e("IYZICO_CUSTOMER_GSM_NUMBER", "+905350000000"),
      billingAddress: address,
    }
  }

  async createCheckout(user: User, plan: Plan, cycle: BillingCycle): Promise<CheckoutResult> {
    if (!this.isConfigured()) return { error: "iyzico is not configured." }

    const priceCents = priceCentsForCycle(plan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { error: "Plan has no price for this billing cycle." }
    }

    const currency = (plan.currency_code || "TRY").toUpperCase()
    if (!SUPPORTED_CURRENCIES.includes(currency)) {
      return { error: "iyzico subscriptions support only TRY, USD and EUR." }
    }

    try {
      const pricingPlanReference = await this.resolvePricingPlanReference(
        plan,
        cycle,
        priceCents,
        currency
      )
      if (!pricingPlanReference) return { error: "iyzico pricing plan creation failed." }

      const { res, json } = await this.send("POST", "/v2/subscription/checkoutform/initialize", {
        locale: "en",
        conversationId: String(user.id),
        callbackUrl: this.callbackUrl(),
        pricingPlanReferenceCode: pricingPlanReference,
        subscriptionInitialStatus: "ACTIVE",
        customer: this.customerPayload(user),
      })

      if (!this.isOk(res, json)) {
        console.error("[iyzico] initialize checkout failed:", json, "user:", user.id)
        return { error: this.errorOf(json, "iyzico checkout could not be started.") }
      }

      // Unlike the retrieve endpoints, initialize returns these at the top level.
      const token = json.token
      const content = json.checkoutFormContent
      if (!token || !content) return { error: "iyzico returned no checkout form." }

      const expiresInSeconds = Number(json.tokenExpireTime) || 1800
      const row = {
        user_id: user.id,
        plan_id: plan.id,
        billing_cycle: cycle,
        pricing_plan_reference_code: pricingPlanReference,
        checkout_form_content: content,
        expires_at: new Date(Date.now() + expiresInSeconds * 1000),
        consumed_at: null,
      }
      await prisma.iyzicoCheckoutSession.upsert({
        where: { token },
        update: row,
        create: { token, ...row },
      })

      return { url: `${this.appUrl()}/billing/iyzico/form/${encodeURIComponent(token)}` }
    } catch (e) {
      return { error: (e as Error).message }
    }
  }

  /**
   * Fulfil a checkout token. Called from the iyzico callback and safe to re-run —
   * the subscription is keyed on its reference code.
   */
  async fulfillCheckoutSession(sessionId: string): Promise<OpResult> {
    if (!this.isConfigured()) return { ok: false, error: "iyzico is not configured." }

    const session = await prisma.iyzicoCheckoutSession.findUnique({ where: { token: sessionId } })
    if (!session) return { ok: false, error: "Unknown iyzico checkout token." }

    // The row was already being stamped `consumed_at` at the end of this method,
    // but nothing read it back, so re-opening the callback URL re-ran activation
    // and could revive a cancelled subscription. Claim it up front instead —
    // the UPDATE is the lock, so concurrent returns cannot both proceed.
    const claimed = await prisma.iyzicoCheckoutSession.updateMany({
      where: { token: sessionId, consumed_at: null },
      data: { consumed_at: new Date() },
    })
    if (claimed.count !== 1) return { ok: true, error: null }

    const { res, json } = await this.send("GET", `/v2/subscription/checkoutform/${sessionId}`)
    if (!this.isOk(res, json)) {
      return { ok: false, error: this.errorOf(json, "iyzico checkout is not complete.") }
    }

    const data = (json.data ?? {}) as Record<string, unknown>
    const reference = (data.referenceCode as string | undefined) ?? ""
    if (!reference) return { ok: false, error: "iyzico checkout is not complete." }

    const trialDays = Number(data.trialDays ?? 0)
    const { subscription, created } = await upsertSubscription({
      gateway: "iyzico",
      gatewaySubscriptionId: reference,
      userId: session.user_id,
      planId: session.plan_id,
      billingCycle: session.billing_cycle as BillingCycle,
      status: this.mapStatus(String(data.subscriptionStatus ?? "")),
      startsAt: new Date(),
      endsAt: null,
      renewsAt: this.nextRenewal(session.billing_cycle as BillingCycle),
      trialEndsAt: trialDays > 0 ? new Date(Date.now() + trialDays * 86_400_000) : null,
      metadata: {
        customer_reference_code: data.customerReferenceCode ?? null,
        pricing_plan_reference_code:
          data.pricingPlanReferenceCode ?? session.pricing_plan_reference_code,
        parent_reference_code: data.parentReferenceCode ?? null,
        mode: this.mode(),
      },
    })

    await prisma.iyzicoCheckoutSession.update({
      where: { token: sessionId },
      data: { consumed_at: new Date() },
    })

    // The first order's webhook can land before this row exists, in which case it
    // was dropped; backfilling from the subscription detail recovers that payment.
    await this.syncOrders(subscription)

    if (created) {
      await dispatchSubscriptionEvent("subscription.started", "iyzico", subscription)
    }

    return { ok: true, error: null, subscription }
  }

  // ─── Webhooks ─────────────────────────────────────────────────────────────

  /**
   * X-IYZ-SIGNATURE-V3 over merchantId + secretKey + event fields, keyed by the
   * secret. The merchant id is not in the payload, which is why it is a stored
   * credential.
   */
  private verifyWebhook(
    signature: string,
    eventType: string,
    subscriptionReference: string,
    orderReference: string,
    customerReference: string
  ): boolean {
    if (this.merchantId === "") {
      if (process.env.NODE_ENV === "production") {
        console.warn("[iyzico] merchant id not configured in production — webhook rejected")
        return false
      }
      return true
    }

    if (!signature) return false

    const message =
      this.merchantId +
      this.secretKey +
      eventType +
      subscriptionReference +
      orderReference +
      customerReference
    const expected = createHmac("sha256", this.secretKey).update(message).digest("hex")

    if (expected.length !== signature.length || expected !== signature) {
      console.warn("[iyzico] webhook signature verification failed:", eventType)
      return false
    }
    return true
  }

  async handleWebhook(req: Request): Promise<Response> {
    const raw = await req.text()
    let data: Record<string, unknown> = {}
    try {
      data = JSON.parse(raw || "{}") as Record<string, unknown>
    } catch {
      data = {}
    }

    const eventType = String(data.iyziEventType ?? "")
    const subscriptionReference = String(data.subscriptionReferenceCode ?? "")
    const orderReference = String(data.orderReferenceCode ?? "")
    const customerReference = String(data.customerReferenceCode ?? "")

    const signature = req.headers.get("X-IYZ-SIGNATURE-V3") ?? ""
    if (
      !this.verifyWebhook(
        signature,
        eventType,
        subscriptionReference,
        orderReference,
        customerReference
      )
    ) {
      return new Response("Invalid signature", { status: 401 })
    }

    const eventId = String(data.iyziReferenceCode ?? "")
    if (eventId && !(await isNewEvent("iyzico", eventId))) {
      return new Response("OK", { status: 200 })
    }

    await recordBillingEvent({
      gateway: "iyzico",
      eventId: eventId || null,
      eventType: eventType || "unknown",
      payload: data,
    })

    try {
      const subscription = await prisma.subscription.findFirst({
        where: { gateway: "iyzico", gateway_subscription_id: subscriptionReference },
      })

      if (!subscription) {
        // The customer has not returned to the callback yet, and the payload
        // carries nothing that identifies the user. fulfillCheckoutSession()
        // backfills the order once they land.
        console.info(
          "[iyzico] webhook for unknown subscription — deferred to checkout callback:",
          subscriptionReference,
          eventType
        )
        return new Response("OK", { status: 200 })
      }

      if (eventType === "subscription.order.success") {
        await this.syncOrders(subscription, orderReference)
      } else if (eventType === "subscription.order.failure") {
        await prisma.subscription.update({
          where: { id: subscription.id },
          data: { status: "past_due" },
        })
      }
    } catch (e) {
      console.error("[iyzico] webhook handler failed:", eventType, e)
      if (eventId) await releaseEvent("iyzico", eventId)
      return new Response("Handler error", { status: 500 })
    }

    return new Response("OK", { status: 200 })
  }

  // ─── Order → transaction reconciliation ───────────────────────────────────

  /**
   * Record any settled order on this subscription as a payment transaction.
   * Orders are the only place a payment id surfaces, so this is also what makes
   * refunds possible later.
   */
  private async syncOrders(
    subscription: Subscription,
    onlyOrderReference?: string
  ): Promise<void> {
    const detail = await this.subscriptionDetail(subscription.gateway_subscription_id ?? "")
    if (!detail) return

    const orders = detail.orders
    if (!Array.isArray(orders)) return

    for (const order of orders as IyzicoOrder[]) {
      const reference = order.referenceCode ?? ""
      if (!reference || (onlyOrderReference && reference !== onlyOrderReference)) continue
      if (order.orderStatus !== "SUCCESS") continue

      const amountCents = Math.round(Number(order.price ?? 0) * 100)
      const currency = (order.currencyCode ?? "TRY").toUpperCase()

      // The signup charge is announced by subscription.started; only later orders
      // are renewals. Checked before the insert, while the count still excludes
      // this one.
      const isRenewal = await hasPaidTransaction("iyzico", subscription.id)

      const { created } = await recordTransaction({
        gateway: "iyzico",
        gatewayTransactionId: reference,
        userId: subscription.user_id,
        subscriptionId: subscription.id,
        amountCents,
        currencyCode: currency,
        status: "paid",
        payload: {
          order,
          // Refunds are issued against the payment, not the order.
          payment_id: this.paymentIdOf(order),
        },
      })
      if (!created) continue

      const updated = await prisma.subscription.update({
        where: { id: subscription.id },
        data: {
          status: "active",
          renews_at:
            this.periodEnd(order) ??
            this.nextRenewal((subscription.billing_cycle as BillingCycle) ?? "month"),
        },
      })

      if (isRenewal) {
        await dispatchSubscriptionEvent("subscription.renewed", "iyzico", updated, {
          amount_cents: amountCents,
          currency_code: currency,
        })
      }
    }
  }

  /** The detail endpoint is documented as paginated but responds flat; tolerate both. */
  private async subscriptionDetail(reference: string): Promise<Record<string, unknown> | null> {
    if (!reference) return null
    const { res, json } = await this.send("GET", `/v2/subscription/subscriptions/${reference}`)
    if (!this.isOk(res, json)) {
      console.warn("[iyzico] subscription detail failed:", reference, json)
      return null
    }
    const data = (json.data ?? {}) as Record<string, unknown>
    const items = data.items
    if (Array.isArray(items) && items.length > 0) return items[0] as Record<string, unknown>
    return data
  }

  private paymentIdOf(order: IyzicoOrder): string | null {
    for (const attempt of order.paymentAttempts ?? []) {
      if (attempt.paymentStatus === "SUCCESS" && attempt.paymentId) {
        return String(attempt.paymentId)
      }
    }
    return null
  }

  private periodEnd(order: IyzicoOrder): Date | null {
    const endPeriod = Number(order.endPeriod ?? 0)
    return endPeriod > 0 ? new Date(endPeriod) : null
  }

  private nextRenewal(cycle: BillingCycle): Date {
    const d = new Date()
    if (cycle === "year") d.setFullYear(d.getFullYear() + 1)
    else d.setMonth(d.getMonth() + 1)
    return d
  }

  private mapStatus(status: string): string {
    switch (status.toUpperCase()) {
      case "ACTIVE":
        return "active"
      case "PENDING":
        return "incomplete"
      case "UNPAID":
        return "past_due"
      case "CANCELED":
      case "EXPIRED":
      case "UPGRADED":
        return "canceled"
      default:
        return "incomplete"
    }
  }

  // ─── Lifecycle ────────────────────────────────────────────────────────────

  async cancel(sub: Subscription): Promise<boolean> {
    if (sub.gateway !== "iyzico" || !this.isConfigured()) return false

    const { res, json } = await this.send(
      "POST",
      `/v2/subscription/subscriptions/${sub.gateway_subscription_id}/cancel`,
      { locale: "en", subscriptionReferenceCode: sub.gateway_subscription_id }
    )

    if (this.isOk(res, json)) {
      await prisma.subscription.update({
        where: { id: sub.id },
        data: { status: "canceled", ends_at: new Date() },
      })
      return true
    }

    console.error("[iyzico] cancel failed:", sub.id, json)
    return false
  }

  async sync(sub: Subscription): Promise<boolean> {
    if (sub.gateway !== "iyzico" || !this.isConfigured()) return false

    const detail = await this.subscriptionDetail(sub.gateway_subscription_id ?? "")
    if (!detail) return false

    await prisma.subscription.update({
      where: { id: sub.id },
      data: { status: this.mapStatus(String(detail.subscriptionStatus ?? "")) },
    })
    await this.syncOrders(sub)
    return true
  }

  /**
   * iyzico upgrades only within the same product and the same billing interval,
   * and mint a brand-new subscription rather than mutating the old one.
   */
  async changePlan(sub: Subscription, newPlan: Plan, cycle: BillingCycle): Promise<OpResult> {
    if (sub.gateway !== "iyzico" || !this.isConfigured()) {
      return { ok: false, error: "iyzico is not configured." }
    }
    if (cycle !== sub.billing_cycle) {
      return {
        ok: false,
        error:
          "iyzico cannot switch billing interval on an existing subscription — cancel and resubscribe instead.",
      }
    }

    const priceCents = priceCentsForCycle(newPlan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { ok: false, error: "New plan has no price for this billing cycle." }
    }

    const currency = (newPlan.currency_code || "TRY").toUpperCase()
    if (!SUPPORTED_CURRENCIES.includes(currency)) {
      return { ok: false, error: "iyzico subscriptions support only TRY, USD and EUR." }
    }

    const pricingPlanReference = await this.resolvePricingPlanReference(
      newPlan,
      cycle,
      priceCents,
      currency
    )
    if (!pricingPlanReference) return { ok: false, error: "iyzico pricing plan creation failed." }

    const { res, json } = await this.send(
      "POST",
      `/v2/subscription/subscriptions/${sub.gateway_subscription_id}/upgrade`,
      {
        locale: "en",
        subscriptionReferenceCode: sub.gateway_subscription_id,
        newPricingPlanReferenceCode: pricingPlanReference,
        upgradePeriod: "NOW",
        useTrial: false,
        resetRecurrenceCount: false,
      }
    )

    if (!this.isOk(res, json)) {
      console.error("[iyzico] upgrade failed:", sub.id, json)
      return { ok: false, error: this.errorOf(json, "iyzico plan change failed.") }
    }

    const data = (json.data ?? {}) as Record<string, unknown>
    const newReference = (data.referenceCode as string | undefined) ?? sub.gateway_subscription_id
    const existingMeta = (sub.gateway_metadata as Record<string, unknown> | null) ?? {}

    await prisma.subscription.update({
      where: { id: sub.id },
      data: {
        plan_id: newPlan.id,
        billing_cycle: cycle,
        // The old reference is retired; follow the subscription to its new identity.
        gateway_subscription_id: newReference,
        status: this.mapStatus(String(data.subscriptionStatus ?? "ACTIVE")),
        gateway_metadata: {
          ...existingMeta,
          pricing_plan_reference_code: pricingPlanReference,
          parent_reference_code: data.parentReferenceCode ?? null,
        },
      },
    })

    return { ok: true, error: null }
  }

  /**
   * Refunds go through the v1 payment API, which needs a paymentTransactionId —
   * two hops from the payment id we recorded with the order.
   */
  async refund(transaction: PaymentTransaction, amountCents?: number | null): Promise<OpResult> {
    if (!this.isConfigured()) return { ok: false, error: "iyzico is not configured." }

    const payload = (transaction.payload as Record<string, unknown> | null) ?? {}
    const paymentId = payload.payment_id
    if (!paymentId) {
      return {
        ok: false,
        error:
          "No iyzico payment id recorded for this transaction — refund from the iyzico dashboard.",
      }
    }

    const paymentTransactionId = await this.paymentTransactionId(String(paymentId))
    if (!paymentTransactionId) {
      return {
        ok: false,
        error: "iyzico payment detail lookup failed — refund from the iyzico dashboard.",
      }
    }

    const cents = amountCents ?? transaction.amount_cents

    const { res, json } = await this.send("POST", "/payment/refund", {
      locale: "en",
      conversationId: String(transaction.id),
      paymentTransactionId,
      price: this.price(cents),
      currency: (transaction.currency_code || "TRY").toUpperCase(),
      ip: "127.0.0.1",
    })

    if (!this.isOk(res, json)) {
      console.error("[iyzico] refund failed:", transaction.id, json)
      return { ok: false, error: this.errorOf(json, "iyzico refund failed.") }
    }

    await markTransactionRefunded(transaction.id, cents)
    return { ok: true, error: null }
  }

  private async paymentTransactionId(paymentId: string): Promise<string | null> {
    const { res, json } = await this.send("POST", "/payment/detail", {
      locale: "en",
      paymentId,
    })
    if (!this.isOk(res, json)) {
      console.warn("[iyzico] payment detail failed:", paymentId, json)
      return null
    }
    const id = json.itemTransactions?.[0]?.paymentTransactionId
    return id ? String(id) : null
  }
}

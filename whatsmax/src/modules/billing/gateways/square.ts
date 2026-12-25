import crypto from "crypto"
import type { Plan, Subscription, User } from "@prisma/client"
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
  priceCentsForCycle,
  recordBillingEvent,
  recordTransaction,
  releaseEvent,
  upsertSubscription,
} from "../shared"

/**
 * Square — recurring billing via the Catalog + Subscriptions API.
 * Markets: US, Canada, UK, Australia, Ireland, France, Spain, Japan.
 *
 * Flow:
 *   1. Upsert a catalog Subscription Plan + Plan Variation for the app plan+cycle
 *      (cadence MONTHLY / ANNUAL) and read back the variation id.
 *   2. Create (or reuse) a Square Customer for the user.
 *   3. Create a Subscription with no card on file → Square generates an Invoice each
 *      billing cycle and emails a hosted payment page. We return the first invoice's
 *      public_url as the checkout redirect.
 *   4. Each paid invoice fires an invoice.payment_made webhook → record the
 *      transaction and (on the first one) activate the subscription.
 *
 * Webhook security: HMAC-SHA256 of (notificationUrl + rawBody) keyed by the signature
 * key, base64-encoded, in the x-square-hmacsha256-signature header.
 *
 * Credential mapping: secret_key = Access Token, publishable_key = Location ID,
 * webhook_secret = Webhook Signature Key.
 *
 * Refunds require a Square payment id, which the invoice webhook does not expose;
 * refunds must therefore be issued from the Square Dashboard.
 *
 * Port of app/Services/Billing/SquareGateway.php.
 */
const SQUARE_API_VERSION = "2024-12-18"

export class SquareGateway implements BillingGateway {
  readonly key = "square" as const
  private accessToken: string
  private locationId: string
  private signatureKey: string
  private testMode: boolean

  constructor(creds: GatewayCredentials | null) {
    this.accessToken = creds?.creds.secret_key ?? creds?.creds.access_token ?? ""
    this.locationId = creds?.creds.publishable_key ?? creds?.creds.location_id ?? ""
    this.signatureKey = creds?.creds.webhook_secret ?? creds?.creds.signature_key ?? ""
    this.testMode = creds?.testMode ?? true
  }

  static async create(): Promise<SquareGateway> {
    return new SquareGateway(await loadGatewayCredentials("square"))
  }

  name(): string {
    return "Square"
  }

  isConfigured(): boolean {
    return this.accessToken !== "" && this.locationId !== ""
  }

  private baseUrl(): string {
    return this.testMode
      ? "https://connect.squareupsandbox.com"
      : "https://connect.squareup.com"
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.accessToken}`,
      "Square-Version": SQUARE_API_VERSION,
      "Content-Type": "application/json",
    }
  }

  private uuid(): string {
    return crypto.randomUUID()
  }

  async createCheckout(user: User, plan: Plan, cycle: BillingCycle): Promise<CheckoutResult> {
    if (!this.isConfigured()) return { error: "Square is not configured." }
    const priceCents = priceCentsForCycle(plan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { error: "Plan has no price for this billing cycle." }
    }
    const currency = (plan.currency_code || "USD").toUpperCase()

    try {
      const variationId = await this.upsertPlanVariation(plan, cycle, priceCents, currency)
      if (!variationId) return { error: "Square catalog plan creation failed." }

      const customerId = await this.upsertCustomer(user)
      if (!customerId) return { error: "Square customer creation failed." }

      const subRes = await fetch(`${this.baseUrl()}/v2/subscriptions`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({
          idempotency_key: this.uuid(),
          location_id: this.locationId,
          plan_variation_id: variationId,
          customer_id: customerId,
        }),
      })
      const subJson = (await subRes.json().catch(() => ({}))) as {
        subscription?: { id?: string }
        errors?: { detail?: string }[]
      }
      if (!subRes.ok || !subJson.subscription?.id) {
        return { error: subJson.errors?.[0]?.detail ?? "Square subscription creation failed." }
      }
      const subscriptionId = subJson.subscription.id

      // Record the pending subscription locally; the invoice webhook activates it.
      await upsertSubscription({
        gateway: "square",
        gatewaySubscriptionId: subscriptionId,
        userId: user.id,
        planId: plan.id,
        billingCycle: cycle,
        status: "incomplete",
        startsAt: new Date(),
        endsAt: null,
        metadata: { customer_id: customerId, plan_variation_id: variationId, currency },
      })

      const url = (await this.firstInvoiceUrl(subscriptionId)) ?? SUCCESS_URL
      return { url }
    } catch (e) {
      return { error: (e as Error).message }
    }
  }

  private async upsertPlanVariation(
    plan: Plan,
    cycle: BillingCycle,
    priceCents: number,
    currency: string
  ): Promise<string | null> {
    const cadence = cycle === "year" ? "ANNUAL" : "MONTHLY"
    const res = await fetch(`${this.baseUrl()}/v2/catalog/object`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        idempotency_key: this.uuid(),
        object: {
          type: "SUBSCRIPTION_PLAN",
          id: "#plan",
          subscription_plan_data: {
            name: `${plan.name} (${cycle})`,
            subscription_plan_variations: [
              {
                type: "SUBSCRIPTION_PLAN_VARIATION",
                id: "#variation",
                subscription_plan_variation_data: {
                  name: `${cycle.charAt(0).toUpperCase()}${cycle.slice(1)}ly`,
                  phases: [
                    {
                      cadence,
                      pricing: {
                        type: "STATIC",
                        price_money: { amount: priceCents, currency },
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
      }),
    })
    if (!res.ok) {
      console.error("[square] upsert catalog plan failed:", await res.json().catch(() => ({})))
      return null
    }
    const json = (await res.json()) as {
      catalog_object?: {
        subscription_plan_data?: { subscription_plan_variations?: { id?: string }[] }
      }
    }
    return json.catalog_object?.subscription_plan_data?.subscription_plan_variations?.[0]?.id ?? null
  }

  private async upsertCustomer(user: User): Promise<string | null> {
    const refId = `user_${user.id}`
    const searchRes = await fetch(`${this.baseUrl()}/v2/customers/search`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ query: { filter: { reference_id: { exact: refId } } }, limit: 1 }),
    })
    if (searchRes.ok) {
      const found = (await searchRes.json()) as { customers?: { id?: string }[] }
      const existing = found.customers?.[0]?.id
      if (existing) return existing
    }

    const createRes = await fetch(`${this.baseUrl()}/v2/customers`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        idempotency_key: this.uuid(),
        reference_id: refId,
        given_name: user.name ?? `User ${user.id}`,
        email_address: user.email ?? `user${user.id}@placeholder.invalid`,
      }),
    })
    if (!createRes.ok) {
      console.error("[square] create customer failed:", await createRes.json().catch(() => ({})))
      return null
    }
    const json = (await createRes.json()) as { customer?: { id?: string } }
    return json.customer?.id ?? null
  }

  private async firstInvoiceUrl(subscriptionId: string): Promise<string | null> {
    const res = await fetch(`${this.baseUrl()}/v2/subscriptions/${subscriptionId}`, {
      headers: this.headers(),
    })
    if (!res.ok) return null
    const json = (await res.json()) as { subscription?: { invoice_ids?: string[] } }
    const invoiceId = json.subscription?.invoice_ids?.[0]
    if (!invoiceId) return null

    const invRes = await fetch(`${this.baseUrl()}/v2/invoices/${invoiceId}`, {
      headers: this.headers(),
    })
    if (!invRes.ok) return null
    const inv = (await invRes.json()) as { invoice?: { public_url?: string } }
    return inv.invoice?.public_url ?? null
  }

  async handleWebhook(req: Request): Promise<Response> {
    const payload = await req.text()

    if (this.signatureKey === "" && process.env.NODE_ENV === "production") {
      return new Response("Signature key not configured", { status: 401 })
    }
    if (this.signatureKey !== "") {
      const sig = req.headers.get("x-square-hmacsha256-signature") ?? ""
      const expected = crypto
        .createHmac("sha256", this.signatureKey)
        .update(webhookUrl("square") + payload)
        .digest("base64")
      if (!safeEqual(expected, sig)) {
        return new Response("Invalid signature", { status: 401 })
      }
    }

    const data = JSON.parse(payload || "{}") as {
      type?: string
      event_id?: string
      data?: { object?: Record<string, unknown> }
    }
    const eventId = data.event_id ?? ""
    if (eventId && !(await isNewEvent("square", eventId))) {
      return new Response("OK", { status: 200 })
    }
    await recordBillingEvent({
      gateway: "square",
      eventId,
      eventType: data.type ?? "unknown",
      payload: data,
    })

    try {
      const obj = data.data?.object ?? {}
      switch (data.type) {
        case "invoice.payment_made":
          await this.handleInvoicePaid((obj.invoice ?? {}) as Record<string, unknown>)
          break
        case "invoice.scheduled_charge_failed":
          await this.handleInvoiceFailed((obj.invoice ?? {}) as Record<string, unknown>)
          break
        case "subscription.updated":
          await this.handleSubscriptionUpdated((obj.subscription ?? {}) as Record<string, unknown>)
          break
        default:
          break
      }
    } catch (e) {
      if (eventId) await releaseEvent("square", eventId)
      console.error("[square-webhook] handler failed:", (e as Error).message)
      return new Response("Handler error", { status: 500 })
    }

    return new Response("OK", { status: 200 })
  }

  private async handleInvoicePaid(invoice: Record<string, unknown>): Promise<void> {
    const subscriptionId = String(invoice.subscription_id ?? "")
    const invoiceId = String(invoice.id ?? "")
    if (!subscriptionId || !invoiceId) return

    const subscription = await prisma.subscription.findFirst({
      where: { gateway: "square", gateway_subscription_id: subscriptionId },
    })
    if (!subscription) return

    const wasActive = await hasPaidTransaction("square", subscription.id)

    const plan = await prisma.plan.findUnique({ where: { id: subscription.plan_id } })
    const cycle = (subscription.billing_cycle as BillingCycle) ?? "month"
    const amountCents = plan ? priceCentsForCycle(plan, cycle) ?? 0 : 0
    const meta = (subscription.gateway_metadata ?? {}) as Record<string, string>
    const currency = (meta.currency || "USD").toUpperCase()

    const { created } = await recordTransaction({
      gateway: "square",
      gatewayTransactionId: invoiceId,
      userId: subscription.user_id,
      subscriptionId: subscription.id,
      amountCents,
      currencyCode: currency,
      status: "paid",
      payload: invoice,
    })
    if (!created) return

    const renewsAt = cycle === "year" ? addMonths(new Date(), 12) : addMonths(new Date(), 1)
    const updated = await prisma.subscription.update({
      where: { id: subscription.id },
      data: { status: "active", renews_at: renewsAt },
    })

    if (!wasActive) {
      await dispatchSubscriptionEvent("subscription.started", "square", updated)
    } else {
      await dispatchSubscriptionEvent("subscription.renewed", "square", updated, {
        amount_cents: amountCents,
        currency,
      })
    }
  }

  private async handleInvoiceFailed(invoice: Record<string, unknown>): Promise<void> {
    const subscriptionId = String(invoice.subscription_id ?? "")
    if (!subscriptionId) return
    const sub = await prisma.subscription.findFirst({
      where: { gateway: "square", gateway_subscription_id: subscriptionId },
    })
    if (sub) {
      await prisma.subscription.update({ where: { id: sub.id }, data: { status: "past_due" } })
    }
  }

  private async handleSubscriptionUpdated(sub: Record<string, unknown>): Promise<void> {
    const subscriptionId = String(sub.id ?? "")
    if (!subscriptionId) return
    const existing = await prisma.subscription.findFirst({
      where: { gateway: "square", gateway_subscription_id: subscriptionId },
    })
    if (existing) {
      await prisma.subscription.update({
        where: { id: existing.id },
        data: { status: mapSquareStatus(String(sub.status ?? "")) },
      })
    }
  }

  async cancel(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "square" || !this.isConfigured()) return false
    const res = await fetch(
      `${this.baseUrl()}/v2/subscriptions/${subscription.gateway_subscription_id}/cancel`,
      { method: "POST", headers: this.headers() }
    )
    if (res.ok) {
      const updated = await prisma.subscription.update({
        where: { id: subscription.id },
        data: { status: "canceled", ends_at: new Date() },
      })
      await dispatchSubscriptionEvent("subscription.cancelled", "square", updated)
      return true
    }
    console.error("[square] cancel failed:", await res.json().catch(() => ({})))
    return false
  }

  async sync(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "square" || !this.isConfigured()) return false
    const res = await fetch(
      `${this.baseUrl()}/v2/subscriptions/${subscription.gateway_subscription_id}`,
      { headers: this.headers() }
    )
    if (!res.ok) return false
    const json = (await res.json()) as { subscription?: { status?: string } }
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: { status: mapSquareStatus(json.subscription?.status ?? "") },
    })
    return true
  }

  async changePlan(subscription: Subscription, newPlan: Plan, cycle: BillingCycle): Promise<OpResult> {
    if (subscription.gateway !== "square" || !this.isConfigured()) {
      return { ok: false, error: "Square is not configured." }
    }
    const priceCents = priceCentsForCycle(newPlan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { ok: false, error: "New plan has no price for this billing cycle." }
    }
    const meta = (subscription.gateway_metadata ?? {}) as Record<string, string>
    const currency = (newPlan.currency_code || meta.currency || "USD").toUpperCase()

    const variationId = await this.upsertPlanVariation(newPlan, cycle, priceCents, currency)
    if (!variationId) return { ok: false, error: "Square catalog plan creation failed." }

    const res = await fetch(
      `${this.baseUrl()}/v2/subscriptions/${subscription.gateway_subscription_id}/swap-plan`,
      {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({ new_plan_variation_id: variationId }),
      }
    )
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { errors?: { detail?: string }[] }
      return { ok: false, error: json.errors?.[0]?.detail ?? "Square plan change failed." }
    }

    const updated = await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        plan_id: newPlan.id,
        billing_cycle: cycle,
        gateway_metadata: { ...meta, plan_variation_id: variationId, currency },
      },
    })
    await dispatchSubscriptionEvent("plan.changed", "square", updated, {
      old_plan_id: subscription.plan_id,
      new_plan_id: newPlan.id,
    })
    return { ok: true, error: null }
  }

  async refund(): Promise<OpResult> {
    // Square invoice webhooks do not expose a refundable payment id.
    return { ok: false, error: "Square refunds must be issued from the Square Dashboard." }
  }

  async fulfillCheckoutSession(): Promise<OpResult> {
    return { ok: false, error: "Square fulfilment is handled via webhook." }
  }
}

function mapSquareStatus(status: string): string {
  switch (status.toUpperCase()) {
    case "ACTIVE":
      return "active"
    case "PENDING":
      return "incomplete"
    case "PAUSED":
    case "DELINQUENT":
      return "past_due"
    case "CANCELED":
    case "DEACTIVATED":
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

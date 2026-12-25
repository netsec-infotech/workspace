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
  updateSubscriptionByGatewayId,
  upsertSubscription,
} from "../shared"
import { env } from "@/lib/env"

/**
 * PayPal Subscriptions gateway — wired to the documented PayPal REST contract via
 * fetch(). createCheckout creates a Product → Plan → Subscription and returns the
 * `approve` link. The webhook verifies the signature with PayPal's
 * verify-webhook-signature endpoint (requires a live webhook id), dedupes, and
 * activates/cancels subscriptions + records PAYMENT.SALE.COMPLETED charges.
 *
 * Needs live credentials (client id/secret, webhook id) to complete end-to-end.
 */
export class PayPalGateway implements BillingGateway {
  readonly key = "paypal" as const
  private clientId: string
  private clientSecret: string
  private webhookId: string
  private sandbox: boolean

  constructor(creds: GatewayCredentials | null) {
    this.clientId = creds?.creds.client_id ?? creds?.creds.publishable_key ?? ""
    this.clientSecret = creds?.creds.client_secret ?? creds?.creds.secret_key ?? ""
    this.webhookId = creds?.creds.webhook_secret ?? creds?.creds.webhook_id ?? ""
    this.sandbox = creds?.testMode ?? true
  }

  static async create(): Promise<PayPalGateway> {
    return new PayPalGateway(await loadGatewayCredentials("paypal"))
  }

  name(): string {
    return "PayPal"
  }

  isConfigured(): boolean {
    return this.clientId !== "" && this.clientSecret !== ""
  }

  private baseUrl(): string {
    return this.sandbox ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com"
  }

  private async getAccessToken(): Promise<string | null> {
    const auth = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString("base64")
    const res = await fetch(`${this.baseUrl()}/v1/oauth2/token`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
    })
    if (!res.ok) return null
    const json = (await res.json()) as { access_token?: string }
    return json.access_token ?? null
  }

  async createCheckout(user: User, plan: Plan, cycle: BillingCycle): Promise<CheckoutResult> {
    if (!this.isConfigured()) return { error: "PayPal is not configured." }
    const priceCents = priceCentsForCycle(plan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { error: "Plan has no price for this billing cycle." }
    }
    const token = await this.getAccessToken()
    if (!token) return { error: "Could not obtain PayPal access token." }

    const amount = (priceCents / 100).toFixed(2)
    const interval = cycle === "year" ? "YEAR" : "MONTH"
    const currency = (plan.currency_code || "USD").toUpperCase()
    const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }

    try {
      // 1) Product
      const productRes = await fetch(`${this.baseUrl()}/v1/catalogs/products`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          name: plan.name,
          description: `${plan.name} subscription`,
          type: "SERVICE",
          category: "SOFTWARE",
        }),
      })
      const product = (await productRes.json()) as { id?: string; message?: string }
      if (!productRes.ok || !product.id) {
        return { error: product.message ?? "PayPal product creation failed." }
      }

      // 2) Plan
      const planRes = await fetch(`${this.baseUrl()}/v1/billing/plans`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          product_id: product.id,
          name: `${plan.name} (${interval})`,
          description: plan.name,
          billing_cycles: [
            {
              frequency: { interval_unit: interval, interval_count: 1 },
              tenure_type: "REGULAR",
              sequence: 1,
              total_cycles: 0,
              pricing_scheme: { fixed_price: { value: amount, currency_code: currency } },
            },
          ],
          payment_preferences: { auto_bill_outstanding: true },
        }),
      })
      const ppPlan = (await planRes.json()) as { id?: string; message?: string }
      if (!planRes.ok || !ppPlan.id) {
        return { error: ppPlan.message ?? "PayPal plan creation failed." }
      }

      // 3) Subscription → returns approval link
      const subRes = await fetch(`${this.baseUrl()}/v1/billing/subscriptions`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          plan_id: ppPlan.id,
          custom_id: `${user.id}|${plan.id}|${cycle}`,
          subscriber: { email_address: user.email },
          application_context: {
            brand_name: env.appName,
            return_url: SUCCESS_URL,
            cancel_url: CANCEL_URL,
          },
        }),
      })
      const sub = (await subRes.json()) as {
        id?: string
        links?: { rel: string; href: string }[]
        message?: string
      }
      if (!subRes.ok) return { error: sub.message ?? "PayPal subscription creation failed." }
      const approve = sub.links?.find((l) => l.rel === "approve")?.href
      if (!approve) return { error: "No approval URL in PayPal response." }
      return { url: approve, subscriptionId: sub.id }
    } catch (e) {
      return { error: (e as Error).message }
    }
  }

  async handleWebhook(req: Request): Promise<Response> {
    const payload = await req.text()

    // Signature verification is mandatory whenever a webhook id is configured.
    if (this.webhookId) {
      const ok = await this.verifySignature(req, payload)
      if (!ok) return new Response("Invalid signature", { status: 401 })
    } else if (process.env.NODE_ENV === "production") {
      return new Response("Webhook ID not configured", { status: 401 })
    }

    const data = JSON.parse(payload || "{}") as {
      id?: string
      event_type?: string
      resource?: Record<string, unknown>
    }
    const eventId = data.id ?? ""
    if (eventId && !(await isNewEvent("paypal", eventId))) {
      return new Response("OK", { status: 200 })
    }
    await recordBillingEvent({
      gateway: "paypal",
      eventId,
      eventType: data.event_type ?? "unknown",
      payload: data,
    })

    try {
      switch (data.event_type) {
        case "BILLING.SUBSCRIPTION.ACTIVATED":
          await this.handleActivated(data.resource ?? {})
          break
        case "BILLING.SUBSCRIPTION.CANCELLED":
        case "BILLING.SUBSCRIPTION.SUSPENDED":
          await this.handleCanceled(data.resource ?? {})
          break
        case "PAYMENT.SALE.COMPLETED":
          await this.handlePaymentCompleted(data.resource ?? {})
          break
        default:
          break
      }
    } catch (e) {
      if (eventId) await releaseEvent("paypal", eventId)
      console.error("[paypal-webhook] handler failed:", (e as Error).message)
      return new Response("Handler error", { status: 500 })
    }
    return new Response("OK", { status: 200 })
  }

  private async handleActivated(resource: Record<string, unknown>): Promise<void> {
    const custom = String(resource.custom_id ?? "")
    const [u, p, c] = custom.split("|")
    const userId = Number(u)
    const planId = Number(p)
    if (!userId || !planId) return
    const subId = String(resource.id ?? "")
    const next = (resource.billing_info as { next_billing_time?: string } | undefined)
      ?.next_billing_time
    const { subscription, created } = await upsertSubscription({
      gateway: "paypal",
      gatewaySubscriptionId: subId,
      userId,
      planId,
      billingCycle: (c as BillingCycle) ?? "month",
      status: "active",
      startsAt: new Date(),
      renewsAt: next ? new Date(next) : null,
    })
    if (created) await dispatchSubscriptionEvent("subscription.started", "paypal", subscription)
  }

  private async handleCanceled(resource: Record<string, unknown>): Promise<void> {
    const subId = String(resource.id ?? "")
    const updated = await updateSubscriptionByGatewayId("paypal", subId, {
      status: "canceled",
      endsAt: new Date(),
    })
    if (updated) await dispatchSubscriptionEvent("subscription.cancelled", "paypal", updated)
  }

  private async handlePaymentCompleted(resource: Record<string, unknown>): Promise<void> {
    const txId = String(resource.id ?? "")
    if (!txId) return
    const ppSubId = String(resource.billing_agreement_id ?? "")
    const subscription = ppSubId
      ? await prisma.subscription.findFirst({
          where: { gateway: "paypal", gateway_subscription_id: ppSubId },
        })
      : null
    const isRenewal = subscription
      ? await hasPaidTransaction("paypal", subscription.id)
      : false
    const amount = resource.amount as { total?: string; currency?: string } | undefined
    const amountCents = Math.round(parseFloat(amount?.total ?? "0") * 100)
    const currency = (amount?.currency ?? "USD").toUpperCase()
    const { created } = await recordTransaction({
      gateway: "paypal",
      gatewayTransactionId: txId,
      userId: subscription?.user_id ?? null,
      subscriptionId: subscription?.id ?? null,
      amountCents,
      currencyCode: currency,
      status: "paid",
      payload: resource,
    })
    if (created && isRenewal && subscription) {
      await this.sync(subscription)
      await dispatchSubscriptionEvent("subscription.renewed", "paypal", subscription, {
        amount_cents: amountCents,
        currency,
      })
    }
  }

  async cancel(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "paypal" || !this.isConfigured()) return false
    const token = await this.getAccessToken()
    if (!token) return false
    const res = await fetch(
      `${this.baseUrl()}/v1/billing/subscriptions/${subscription.gateway_subscription_id}/cancel`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Cancelled by user." }),
      }
    )
    if (res.ok || res.status === 204) {
      const updated = await prisma.subscription.update({
        where: { id: subscription.id },
        data: { status: "canceled", ends_at: new Date() },
      })
      await dispatchSubscriptionEvent("subscription.cancelled", "paypal", updated)
      return true
    }
    return false
  }

  async sync(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "paypal" || !this.isConfigured()) return false
    const token = await this.getAccessToken()
    if (!token) return false
    const res = await fetch(
      `${this.baseUrl()}/v1/billing/subscriptions/${subscription.gateway_subscription_id}`,
      { headers: { Authorization: `Bearer ${token}` } }
    )
    if (!res.ok) return false
    const json = (await res.json()) as {
      status?: string
      billing_info?: { next_billing_time?: string }
    }
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        status: mapPayPalStatus(json.status ?? ""),
        renews_at: json.billing_info?.next_billing_time
          ? new Date(json.billing_info.next_billing_time)
          : subscription.renews_at,
      },
    })
    return true
  }

  async changePlan(): Promise<OpResult> {
    // PayPal plan changes require cancel + re-subscribe via the hosted flow.
    return { ok: false, error: "Plan changes must be completed by re-subscribing via PayPal." }
  }

  async fulfillCheckoutSession(): Promise<OpResult> {
    // PayPal fulfilment is webhook-driven (BILLING.SUBSCRIPTION.ACTIVATED).
    return { ok: false, error: "PayPal fulfilment is handled via webhook." }
  }

  async refund(transaction: PaymentTransaction, amountCents?: number | null): Promise<OpResult> {
    const token = await this.getAccessToken()
    if (!token) return { ok: false, error: "Could not retrieve PayPal access token." }

    const captureId = transaction.gateway_transaction_id
    if (!captureId) return { ok: false, error: "No gateway transaction ID for refund." }

    const body: Record<string, unknown> = {}
    if (amountCents) {
      body.amount = {
        value: (amountCents / 100).toFixed(2),
        currency_code: (transaction.currency_code || "USD").toUpperCase(),
      }
    }

    const res = await fetch(`${this.baseUrl()}/v2/payments/captures/${captureId}/refund`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { message?: string }
      console.error("[paypal] refund failed:", json)
      return { ok: false, error: json.message ?? "PayPal refund failed." }
    }

    await markTransactionRefunded(transaction.id, amountCents ?? transaction.amount_cents)
    return { ok: true, error: null }
  }

  private async verifySignature(req: Request, payload: string): Promise<boolean> {
    const token = await this.getAccessToken()
    if (!token) return false
    const res = await fetch(`${this.baseUrl()}/v1/notifications/verify-webhook-signature`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        auth_algo: req.headers.get("paypal-auth-algo") ?? "",
        cert_url: req.headers.get("paypal-cert-url") ?? "",
        transmission_id: req.headers.get("paypal-transmission-id") ?? "",
        transmission_sig: req.headers.get("paypal-transmission-sig") ?? "",
        transmission_time: req.headers.get("paypal-transmission-time") ?? "",
        webhook_id: this.webhookId,
        webhook_event: JSON.parse(payload || "{}"),
      }),
    })
    if (!res.ok) return false
    const json = (await res.json()) as { verification_status?: string }
    return json.verification_status === "SUCCESS"
  }
}

function mapPayPalStatus(status: string): string {
  switch (status.toUpperCase()) {
    case "ACTIVE":
      return "active"
    case "SUSPENDED":
      return "past_due"
    case "CANCELLED":
    case "EXPIRED":
      return "canceled"
    case "APPROVAL_PENDING":
    case "APPROVED":
      return "incomplete"
    default:
      return status.toLowerCase()
  }
}

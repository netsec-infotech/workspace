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
  isNewEvent,
  majorAmount,
  markTransactionRefunded,
  priceCentsForCycle,
  recordBillingEvent,
  recordTransaction,
  releaseEvent,
  upsertSubscription,
} from "../shared"
import { verifyTapSignature } from "../signatures"

const TAP_BASE = "https://api.tap.company/v2"

interface TapCharge {
  id?: string
  status?: string
  amount?: number
  currency?: string
  reference?: { gateway?: string; payment?: string }
  transaction?: { created?: string; url?: string }
  metadata?: Record<string, string>
  card?: { id?: string; payment_agreement?: { id?: string } }
  source?: { id?: string }
  customer?: { id?: string }
  payment_agreement?: { id?: string }
  errors?: { description?: string }[]
}

/** Saved-card identifiers persisted in gateway_metadata (TapGateway::extractSavedCard). */
export interface TapSavedCard {
  card_id: string
  customer_id: string
  payment_agreement_id: string
}

/** Pull saved-card identifiers from a captured charge, checking known/likely paths. */
export function extractTapSavedCard(charge: TapCharge): TapSavedCard {
  return {
    card_id: charge.card?.id || charge.source?.id || "",
    customer_id: charge.customer?.id || "",
    payment_agreement_id: charge.payment_agreement?.id || charge.card?.payment_agreement?.id || "",
  }
}

/** Convert a Tap major-unit amount back to amount_cents (TapGateway::minorAmount). */
export function tapMinorAmount(amount: number): number {
  return Math.round((Number(amount) || 0) * 100)
}

/**
 * Tap Payments (MENA/GCC) recurring billing — port of TapGateway.
 *
 * Tap has no hosted auto-renewing subscription product, so recurring is
 * implemented as merchant-initiated transactions (MIT):
 *
 *   1. First charge: a hosted Charge with save_card=true + 3DS. On the CAPTURED
 *      webhook the saved-card identifiers (card_id, customer_id,
 *      payment_agreement_id) are persisted on the subscription with renews_at.
 *   2. Renewals: the billing-charge-recurring scheduler calls chargeRecurring()
 *      for each Tap subscription whose renews_at has passed. That mints a fresh
 *      token from the saved card and creates an off-session charge.
 *
 * Amounts are MAJOR units with currency-specific precision (3 decimals for
 * KWD/BHD/OMR). Webhooks are verified with Tap's `hashstring` HMAC-SHA256.
 */
export class TapGateway implements BillingGateway {
  readonly key = "tap" as const
  private secretKey: string

  constructor(creds: GatewayCredentials | null) {
    this.secretKey = creds?.creds.secret_key ?? ""
  }

  static async create(): Promise<TapGateway> {
    return new TapGateway(await loadGatewayCredentials("tap"))
  }

  name(): string {
    return "Tap"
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
    if (!this.isConfigured()) return { error: "Tap is not configured." }
    const priceCents = priceCentsForCycle(plan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { error: "Plan has no price for this billing cycle." }
    }
    const currency = (plan.currency_code || "KWD").toUpperCase()
    try {
      // Field-for-field TapGateway::createCheckout. save_card + threeDSecure are
      // what make Tap return the card / customer / payment-agreement ids that
      // every later renewal depends on.
      const res = await fetch(`${TAP_BASE}/charges`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({
          amount: majorAmount(priceCents, currency),
          currency,
          threeDSecure: true,
          save_card: true,
          description: `${plan.name} subscription (${cycle})`,
          metadata: {
            user_id: String(user.id),
            plan_id: String(plan.id),
            billing_cycle: cycle,
            kind: "subscription_initial",
          },
          reference: { transaction: `init_${user.id}_${Math.floor(Date.now() / 1000)}` },
          receipt: { email: false, sms: false },
          customer: { first_name: user.name || `User ${user.id}`, email: user.email },
          source: { id: "src_all" },
          post: { url: webhookUrl("tap") },
          redirect: { url: SUCCESS_URL },
        }),
      })
      const json = (await res.json().catch(() => ({}))) as TapCharge
      if (!res.ok) {
        console.error("[tap] create charge failed:", json)
        return { error: json.errors?.[0]?.description ?? "Tap charge creation failed." }
      }
      const url = json.transaction?.url
      if (!url) return { error: "No payment URL in Tap response." }
      return { url }
    } catch (e) {
      return { error: (e as Error).message }
    }
  }

  async handleWebhook(req: Request): Promise<Response> {
    const payload = await req.text()
    let data: TapCharge = {}
    try {
      data = (JSON.parse(payload || "{}") as TapCharge) ?? {}
    } catch {
      data = {}
    }

    // Mirrors TapGateway::handleWebhook — the `hashstring` header is mandatory in
    // every environment; an unsigned or mis-signed charge is rejected outright.
    if (!this.verifySignature(data, req.headers.get("hashstring") ?? "")) {
      console.warn("[tap-webhook] signature verification failed:", data.id ?? null)
      return new Response("Invalid signature", { status: 401 })
    }

    // Keyed by charge id + status so AUTHORIZED → CAPTURED are distinct events.
    const status = (data.status ?? "").toUpperCase()
    const eventId = `tap:${data.id}_${status}`
    if (!(await isNewEvent("tap", eventId))) {
      return new Response("OK", { status: 200 })
    }
    await recordBillingEvent({
      gateway: "tap",
      eventId,
      eventType: data.status ?? "unknown",
      payload: data,
    })

    try {
      if (status === "CAPTURED" || status === "AUTHORIZED") {
        await this.handleChargeCaptured(data)
      }
      // FAILED/DECLINED first charges create no subscription — nothing to persist.
    } catch (e) {
      await releaseEvent("tap", eventId)
      console.error("[tap-webhook] handler failed:", (e as Error).message)
      return new Response("Handler error", { status: 500 })
    }
    return new Response("OK", { status: 200 })
  }

  /** Verify Tap's `hashstring` header for a charge payload (TapGateway::verifySignature). */
  private verifySignature(charge: TapCharge, hashstring: string): boolean {
    return verifyTapSignature(charge, hashstring, this.secretKey)
  }

  /** TapGateway::handleChargeCaptured — branch on metadata.kind. */
  private async handleChargeCaptured(charge: TapCharge): Promise<void> {
    const metadata = charge.metadata ?? {}
    const kind = metadata.kind ?? "subscription_initial"

    if (kind === "subscription_initial") {
      const subscription = await this.activateFromInitialCharge(charge, metadata)
      if (subscription) await this.recordChargePayment(charge, subscription, true)
      return
    }

    // Recurring charge (created by the scheduler) — resolve by the LOCAL
    // subscription id. It must never create a second Subscription row.
    const localId = Number(metadata.subscription_local_id ?? 0)
    const subscription = localId
      ? await prisma.subscription.findFirst({ where: { id: localId, gateway: "tap" } })
      : null
    if (!subscription) {
      console.warn("[tap] recurring charge captured but subscription not resolved:", charge.id ?? null)
      return
    }
    await this.recordChargePayment(charge, subscription, false)
  }

  /** Create/activate the subscription and persist the saved-card identifiers. */
  private async activateFromInitialCharge(
    charge: TapCharge,
    metadata: Record<string, string>
  ): Promise<Subscription | null> {
    const userId = Number(metadata.user_id ?? 0)
    const planId = Number(metadata.plan_id ?? 0)
    const billingCycle: BillingCycle = metadata.billing_cycle === "year" ? "year" : "month"
    if (!userId || !planId) return null

    const saved = extractTapSavedCard(charge)
    const incomplete = () => !saved.payment_agreement_id || !saved.card_id || !saved.customer_id
    // The webhook payload may omit the payment agreement / saved-card ids. Those
    // are required to bill future cycles, so fetch the authoritative charge.
    if (incomplete()) {
      const full = await this.fetchCharge(charge.id ?? "")
      if (full) {
        const fetched = extractTapSavedCard(full)
        for (const k of Object.keys(saved) as (keyof TapSavedCard)[]) {
          if (!saved[k] && fetched[k]) saved[k] = fetched[k]
        }
      }
    }
    if (incomplete()) {
      console.warn(
        "[tap] saved-card details incomplete after capture — recurring renewals may fail:",
        charge.id ?? null
      )
    }

    // The payment agreement is the stable subscription identifier; fall back to the charge id.
    const gatewaySubId = saved.payment_agreement_id || `tap_${charge.id ?? ""}`

    const { subscription, created } = await upsertSubscription({
      gateway: "tap",
      gatewaySubscriptionId: gatewaySubId,
      userId,
      planId,
      billingCycle,
      status: "active",
      startsAt: new Date(),
      endsAt: null,
      renewsAt: nextRenewal(billingCycle),
      metadata: { ...saved, currency: String(charge.currency ?? "KWD").toUpperCase() },
    })

    if (created) await dispatchSubscriptionEvent("subscription.started", "tap", subscription)
    return subscription
  }

  /**
   * Record a captured charge as a paid transaction exactly once. The first actor
   * to insert the row (webhook or the synchronous scheduler response) advances
   * renews_at and fires the renewal event; the unique
   * (gateway, gateway_transaction_id) index makes that idempotent.
   */
  private async recordChargePayment(
    charge: TapCharge,
    subscription: Subscription,
    isInitial: boolean
  ): Promise<void> {
    const chargeId = charge.id ?? ""
    if (!chargeId) return

    const meta = (subscription.gateway_metadata ?? {}) as Record<string, string>
    const currency = String(charge.currency ?? meta.currency ?? "KWD").toUpperCase()
    const amountCents = tapMinorAmount(Number(charge.amount ?? 0))

    const { created } = await recordTransaction({
      gateway: "tap",
      gatewayTransactionId: chargeId,
      userId: subscription.user_id,
      subscriptionId: subscription.id,
      amountCents,
      currencyCode: currency,
      status: "paid",
      payload: charge,
    })
    if (!created) return // already recorded by the other actor

    if (!isInitial) {
      const cycle: BillingCycle = subscription.billing_cycle === "year" ? "year" : "month"
      const updated = await prisma.subscription.update({
        where: { id: subscription.id },
        data: { renews_at: nextRenewal(cycle) },
      })
      await dispatchSubscriptionEvent("subscription.renewed", "tap", updated, {
        amount_cents: amountCents,
        currency,
      })
    }
  }

  /** Fetch the authoritative charge object from Tap (used to recover saved-card ids). */
  private async fetchCharge(chargeId: string): Promise<TapCharge | null> {
    if (chargeId === "") return null
    try {
      const res = await fetch(`${TAP_BASE}/charges/${encodeURIComponent(chargeId)}`, {
        headers: this.headers(),
      })
      if (res.ok) return (await res.json()) as TapCharge
    } catch (e) {
      console.warn("[tap] fetchCharge failed:", chargeId, (e as Error).message)
    }
    return null
  }

  async cancel(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "tap") return false

    // Tap has no server-side subscription object to cancel; stop billing locally
    // so the scheduler no longer charges the saved card.
    const wasLive = subscription.status !== "canceled"
    const updated = await prisma.subscription.update({
      where: { id: subscription.id },
      data: { status: "canceled", ends_at: new Date() },
    })
    // Laravel only dispatches SubscriptionCancelled from Stripe; the port sends
    // the cancellation mail from every gateway (guarded so it fires once).
    if (wasLive) await dispatchSubscriptionEvent("subscription.cancelled", "tap", updated)
    return true
  }

  async sync(): Promise<boolean> {
    // Tap subscription state is driven entirely by our own charges; nothing to pull.
    return false
  }

  async changePlan(
    subscription: Subscription,
    newPlan: Plan,
    cycle: BillingCycle
  ): Promise<OpResult> {
    if (subscription.gateway !== "tap") return { ok: false, error: "Not a Tap subscription." }

    // Apply on the next cycle: chargeRecurring reads the live plan price each run
    // (TapGateway::changePlan).
    const updated = await prisma.subscription.update({
      where: { id: subscription.id },
      data: { plan_id: newPlan.id, billing_cycle: cycle },
    })
    if (subscription.plan_id !== newPlan.id) {
      await dispatchSubscriptionEvent("plan.changed", "tap", updated, {
        old_plan_id: subscription.plan_id,
        new_plan_id: newPlan.id,
      })
    }
    return { ok: true, error: null, subscription: updated }
  }

  async fulfillCheckoutSession(): Promise<OpResult> {
    return { ok: false, error: "Tap fulfilment is handled via webhook." }
  }

  async refund(transaction: PaymentTransaction, amountCents?: number | null): Promise<OpResult> {
    if (!this.isConfigured()) return { ok: false, error: "Tap is not configured." }

    const chargeId = transaction.gateway_transaction_id
    if (!chargeId) return { ok: false, error: "No gateway transaction ID for refund." }

    const currency = (transaction.currency_code || "KWD").toUpperCase()
    const cents = amountCents ?? transaction.amount_cents

    const res = await fetch(`${TAP_BASE}/refunds`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.secretKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        charge_id: chargeId,
        amount: majorAmount(cents, currency),
        currency,
        reason: "requested_by_customer",
      }),
    })
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { errors?: { description?: string }[] }
      console.error("[tap] refund failed:", json)
      return { ok: false, error: json.errors?.[0]?.description ?? "Tap refund failed." }
    }

    await markTransactionRefunded(transaction.id, cents)
    return { ok: true, error: null }
  }

  /**
   * Merchant-initiated recurring charge from a saved card. Tap has no hosted
   * auto-renewing subscription product, so the scheduler drives renewals: mint a
   * single-use token from the saved card, then create an off-session charge.
   * Port of TapGateway::chargeRecurring.
   */
  async chargeRecurring(subscription: Subscription): Promise<OpResult> {
    if (!this.isConfigured()) return { ok: false, error: "Tap is not configured." }

    const meta = (subscription.gateway_metadata ?? {}) as Record<string, string>
    const cardId = meta.card_id
    const customerId = meta.customer_id
    const agreementId = meta.payment_agreement_id
    if (!cardId || !customerId || !agreementId) {
      return { ok: false, error: "Missing saved-card details for recurring charge." }
    }

    const plan = await prisma.plan.findUnique({ where: { id: subscription.plan_id } })
    if (!plan) return { ok: false, error: "Plan not found for subscription." }

    const cycle = (subscription.billing_cycle as BillingCycle) ?? "month"
    const priceCents = priceCentsForCycle(plan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { ok: false, error: "Plan has no price for this billing cycle." }
    }

    const currency = (meta.currency || plan.currency_code || "KWD").toUpperCase()
    const auth = { Authorization: `Bearer ${this.secretKey}`, "Content-Type": "application/json" }

    // 1) Mint a single-use token from the saved card (tokens expire in ~5 minutes).
    const tokenRes = await fetch(`${TAP_BASE}/tokens`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ saved_card: { card_id: cardId, customer_id: customerId } }),
    })
    const tokenJson = (await tokenRes.json().catch(() => ({}))) as { id?: string }
    if (!tokenRes.ok || !tokenJson.id) {
      console.error("[tap] token from saved card failed:", tokenJson)
      return { ok: false, error: "Could not tokenize the saved card." }
    }

    // 2) Create the off-session (merchant-initiated) charge.
    const chargeRes = await fetch(`${TAP_BASE}/charges`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({
        amount: majorAmount(priceCents, currency),
        currency,
        customer_initiated: false,
        threeDSecure: false,
        save_card: false,
        description: `${plan.name} renewal (${cycle})`,
        metadata: {
          user_id: String(subscription.user_id),
          plan_id: String(subscription.plan_id),
          billing_cycle: cycle,
          kind: "subscription_recurring",
          subscription_local_id: String(subscription.id),
        },
        reference: { transaction: `rnw_${subscription.id}_${Math.floor(Date.now() / 1000)}` },
        payment_agreement: { id: agreementId },
        customer: { id: customerId },
        source: { id: tokenJson.id },
        post: { url: webhookUrl("tap") },
      }),
    })
    const chargeJson = (await chargeRes.json().catch(() => ({}))) as {
      id?: string
      status?: string
      amount?: number
      currency?: string
      errors?: { description?: string }[]
    }
    if (!chargeRes.ok) {
      console.error("[tap] recurring charge failed:", chargeJson)
      return { ok: false, error: chargeJson.errors?.[0]?.description ?? "Tap recurring charge failed." }
    }

    const status = (chargeJson.status ?? "").toUpperCase()
    if (!["CAPTURED", "AUTHORIZED"].includes(status)) {
      // Charge created but not captured (e.g. declined). Mark past_due so the
      // scheduler stops retrying every run.
      await prisma.subscription.update({
        where: { id: subscription.id },
        data: { status: "past_due" },
      })
      return { ok: false, error: `Recurring charge not captured (status: ${status}).` }
    }

    // Synchronous capture — record immediately. The webhook is then a redundant
    // confirm (recordChargePayment dedupes on the charge id).
    await this.recordChargePayment(chargeJson, subscription, false)
    return { ok: true, error: null }
  }
}

/** now()->addYear() / now()->addMonth() (TapGateway::nextRenewal). */
function nextRenewal(cycle: BillingCycle): Date {
  return addMonths(new Date(), cycle === "year" ? 12 : 1)
}

/** Add N calendar months, mirroring Carbon's addMonth/addYear. */
function addMonths(date: Date, months: number): Date {
  const d = new Date(date)
  d.setMonth(d.getMonth() + months)
  return d
}

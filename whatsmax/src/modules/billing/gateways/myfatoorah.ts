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
  majorAmount,
  priceCentsForCycle,
  recordBillingEvent,
  recordTransaction,
  releaseEvent,
  updateSubscriptionByGatewayId,
  upsertSubscription,
  claimCheckoutFulfilment,
  checkoutBelongsToUser,
} from "../shared"

const PROD_URL = "https://api.myfatoorah.com"
const TEST_URL = "https://apitest.myfatoorah.com"

/** One entry of GetPaymentStatus → Data.InvoiceTransactions. */
interface MfInvoiceTransaction {
  TransactionStatus?: string
  PaymentId?: string | number
  CustomerPaymentToken?: string | null
  RecurringModel?: { Token?: string | null } | null
  PaidCurrencyValue?: number | string | null
  TransactionValue?: number | string | null
  PaidCurrency?: string | null
}

/** GetPaymentStatus → Data. */
interface MfPaymentData {
  InvoiceId?: number | string
  InvoiceStatus?: string
  CurrencyIso?: string
  UserDefinedField?: string | null
  InvoiceTransactions?: MfInvoiceTransaction[]
}

interface MfEnvelope<T> {
  IsSuccess?: boolean
  Message?: string | null
  ValidationErrors?: { Name?: string; Error?: string }[] | null
  Data?: T | null
}

/** The user/plan/cycle Laravel packs into UserDefinedField (256 char limit). */
export interface MyFatoorahUserField {
  userId: number
  planId: number
  billingCycle: BillingCycle
}

/** http_build_query(['uid' => ..., 'pid' => ..., 'bc' => ...]) — MyFatoorahGateway::createCheckout. */
export function encodeMyFatoorahUserField(userId: number, planId: number, cycle: BillingCycle): string {
  return new URLSearchParams({ uid: String(userId), pid: String(planId), bc: cycle }).toString()
}

/** parse_str($userField, $meta) — MyFatoorahGateway::fulfillCheckoutSession. */
export function parseMyFatoorahUserField(field: string | null | undefined): MyFatoorahUserField {
  const params = new URLSearchParams(field ?? "")
  const bc = params.get("bc")
  return {
    userId: Math.trunc(Number(params.get("uid") ?? 0)) || 0,
    planId: Math.trunc(Number(params.get("pid") ?? 0)) || 0,
    billingCycle: bc === "year" ? "year" : "month",
  }
}

/**
 * Convert a MyFatoorah major-unit amount back to the app's `amount_cents`.
 * Exact inverse of majorAmount(): 10.5 KWD → 1050, 10.500 KWD → 1050, 19.99 SAR → 1999.
 *
 * Deliberate deviation: Laravel multiplies by 10^decimals (×1000 for KWD/BHD/OMR),
 * so a 10.500 KWD payment is stored as 10500 "cents" and printed as 105.00 on the
 * invoice, while every other consumer of amount_cents (plans, formatMoney,
 * majorAmount, TapGateway::minorAmount) treats it as ×100.
 */
export function myFatoorahMinorAmount(paid: number | string | null | undefined): number {
  return Math.round((Number(paid) || 0) * 100)
}

/** What the activation path needs from a GetPaymentStatus payload. */
export interface MyFatoorahPaidDetails {
  /** CustomerPaymentToken (or RecurringModel.Token) of the successful transaction. */
  cardToken: string | null
  amountCents: number
  currency: string
  /** PaymentId of the successful transaction (what the CallBackUrl ?paymentId carries). */
  paymentId: string | null
}

/**
 * Pull the card token + paid amount from the first successful InvoiceTransaction
 * (the foreach in MyFatoorahGateway::fulfillCheckoutSession). MyFatoorah spells the
 * status "Succss" (sic); Laravel accepts both spellings.
 */
export function extractMyFatoorahPaidDetails(data: MfPaymentData): MyFatoorahPaidDetails {
  const currency = String(data.CurrencyIso || "KWD").toUpperCase()
  for (const tx of data.InvoiceTransactions ?? []) {
    const status = String(tx.TransactionStatus ?? "").toUpperCase()
    if (status !== "SUCCSS" && status !== "SUCCESS") continue
    return {
      cardToken: tx.CustomerPaymentToken || tx.RecurringModel?.Token || null,
      amountCents: myFatoorahMinorAmount(tx.PaidCurrencyValue ?? tx.TransactionValue ?? 0),
      currency: String(tx.PaidCurrency || currency).toUpperCase(),
      paymentId: tx.PaymentId != null && tx.PaymentId !== "" ? String(tx.PaymentId) : null,
    }
  }
  return { cardToken: null, amountCents: 0, currency, paymentId: null }
}

/**
 * MyFatoorah (GCC) recurring billing via card tokenization — port of MyFatoorahGateway.
 *
 * Merchant-initiated transactions (MIT):
 *   1. SendPayment creates a hosted invoice; the customer pays on MyFatoorah.
 *   2. MyFatoorah redirects to the CallBackUrl with ?paymentId=<id>;
 *      fulfillCheckoutSession() verifies it through GetPaymentStatus, stores the
 *      CustomerPaymentToken (card token) + renews_at and activates the subscription.
 *   3. Renewals: the billing-charge-recurring scheduler calls chargeRecurring(), which
 *      posts DirectPayment with the saved token (no customer interaction).
 *
 * MyFatoorah does not sign webhook payloads. Laravel trusts the InvoiceId/InvoiceStatus
 * in the body; this port re-reads the invoice through GetPaymentStatus before acting
 * on it (see handleWebhook).
 *
 * Amounts are MAJOR units with currency precision (3 decimals for KWD/BHD/OMR/JOD/TND).
 */
export class MyFatoorahGateway implements BillingGateway {
  readonly key = "myfatoorah" as const
  private apiKey: string
  private sandbox: boolean

  constructor(creds: GatewayCredentials | null) {
    this.apiKey = creds?.creds.secret_key ?? ""
    this.sandbox = creds?.testMode ?? true
  }

  static async create(): Promise<MyFatoorahGateway> {
    return new MyFatoorahGateway(await loadGatewayCredentials("myfatoorah"))
  }

  name(): string {
    return "MyFatoorah"
  }

  isConfigured(): boolean {
    return this.apiKey !== ""
  }

  private baseUrl(): string {
    return this.sandbox ? TEST_URL : PROD_URL
  }

  /** Http::withToken()->acceptJson()->asJson() */
  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    }
  }

  private async post<T>(
    path: string,
    body: Record<string, unknown>
  ): Promise<{ ok: boolean; json: MfEnvelope<T> }> {
    const res = await fetch(`${this.baseUrl()}${path}`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(body),
    })
    const json = (await res.json().catch(() => ({}))) as MfEnvelope<T>
    return { ok: res.ok && json.IsSuccess === true, json }
  }

  /** GetPaymentStatus by PaymentId or InvoiceId; null when the call fails. */
  private async getPaymentStatus(
    key: string,
    keyType: "PaymentId" | "InvoiceId"
  ): Promise<MfPaymentData | null> {
    const { ok, json } = await this.post<MfPaymentData>("/v2/GetPaymentStatus", {
      Key: key,
      KeyType: keyType,
    })
    if (!ok) {
      console.error("[myfatoorah] GetPaymentStatus failed:", { key, keyType, body: json })
      return null
    }
    return json.Data ?? {}
  }

  async createCheckout(user: User, plan: Plan, cycle: BillingCycle): Promise<CheckoutResult> {
    if (!this.isConfigured()) return { error: "MyFatoorah is not configured." }
    const priceCents = priceCentsForCycle(plan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { error: "Plan has no price for this billing cycle." }
    }

    const currency = (plan.currency_code || "KWD").toUpperCase()
    try {
      // Field-for-field MyFatoorahGateway::createCheckout (SendPayment).
      const { ok, json } = await this.post<{ InvoiceId?: number | string; InvoiceURL?: string }>(
        "/v2/SendPayment",
        {
          NotificationOption: "LNK",
          InvoiceValue: majorAmount(priceCents, currency),
          CurrencyIso: currency,
          CustomerName: user.name || "Customer",
          CustomerEmail: user.email ?? "",
          CallBackUrl: SUCCESS_URL,
          ErrorUrl: CANCEL_URL,
          Language: "en",
          UserDefinedField: encodeMyFatoorahUserField(user.id, plan.id, cycle),
          DisplayCurrencyIso: currency,
        }
      )
      if (!ok) {
        console.error("[myfatoorah] SendPayment failed:", { body: json, user_id: user.id })
        return {
          error:
            json.ValidationErrors?.[0]?.Error ??
            json.Message ??
            "MyFatoorah payment creation failed.",
        }
      }
      const invoiceUrl = json.Data?.InvoiceURL
      if (!invoiceUrl) return { error: "No invoice URL in MyFatoorah response." }
      return { url: invoiceUrl, subscriptionId: String(json.Data?.InvoiceId ?? "") }
    } catch (e) {
      return { error: (e as Error).message }
    }
  }

  /**
   * Called when the customer returns to the success URL — MyFatoorah appends
   * ?paymentId=<id> to the CallBackUrl (MyFatoorahGateway::fulfillCheckoutSession).
   */
  async fulfillCheckoutSession(sessionId: string, expectedUserId?: number | null): Promise<OpResult> {
    if (!this.isConfigured()) return { ok: false, error: "MyFatoorah is not configured." }

    const data = await this.getPaymentStatus(sessionId, "PaymentId")
    if (!data) return { ok: false, error: "Could not verify MyFatoorah payment status." }

    // Laravel records the transaction under the paymentId from the callback URL.
    return this.activateFromPayment(data, sessionId, expectedUserId)
  }

  /**
   * The shared activation path (body of MyFatoorahGateway::fulfillCheckoutSession
   * after GetPaymentStatus): store the card token + renews_at, record the
   * transaction and fire SubscriptionStarted exactly once.
   */
  private async activateFromPayment(
    data: MfPaymentData,
    transactionId: string,
    expectedUserId?: number | null
  ): Promise<OpResult> {
    const invoiceStatus = String(data.InvoiceStatus ?? "").toUpperCase()
    const invoiceId = String(data.InvoiceId ?? transactionId)
    if (invoiceStatus !== "PAID") {
      return { ok: false, error: `Payment not yet completed (status: ${invoiceStatus}).` }
    }

    const paid = extractMyFatoorahPaidDetails(data)

    const { userId, planId, billingCycle } = parseMyFatoorahUserField(data.UserDefinedField)
    if (!userId || !planId) {
      return { ok: false, error: "Missing user/plan metadata in MyFatoorah response." }
    }

    if (!checkoutBelongsToUser(userId, expectedUserId)) {
      return { ok: false, error: "This checkout belongs to another account." }
    }

    // Single-use: without this, each revisit recomputed renews_at from "now"
    // and the card was never charged again.
    if (!(await claimCheckoutFulfilment("myfatoorah", transactionId, userId))) {
      return { ok: true, error: null }
    }

    const { subscription, created } = await upsertSubscription({
      gateway: "myfatoorah",
      gatewaySubscriptionId: invoiceId,
      userId,
      planId,
      billingCycle,
      status: "active",
      startsAt: new Date(),
      endsAt: null,
      renewsAt: nextRenewal(billingCycle),
      metadata: { invoice_id: invoiceId, card_token: paid.cardToken, currency: paid.currency },
    })

    // Deduped on (gateway, gateway_transaction_id); also writes the invoice PDF.
    if (paid.amountCents > 0) {
      await recordTransaction({
        gateway: "myfatoorah",
        gatewayTransactionId: transactionId,
        userId,
        subscriptionId: subscription.id,
        amountCents: paid.amountCents,
        currencyCode: paid.currency,
        status: "paid",
        payload: data,
      })
    }

    if (created) {
      await dispatchSubscriptionEvent("subscription.started", "myfatoorah", subscription)
    }

    return { ok: true, error: null, subscription }
  }

  async handleWebhook(req: Request): Promise<Response> {
    const payload = await req.text()
    let data: { InvoiceId?: unknown; InvoiceStatus?: unknown; Data?: Record<string, unknown> } = {}
    try {
      data = (JSON.parse(payload || "{}") as typeof data) ?? {}
    } catch {
      data = {}
    }

    // MyFatoorahGateway::handleWebhook — no HMAC to verify; the body may be flat or
    // wrapped in Data.
    const invoiceId = String(data.InvoiceId ?? data.Data?.InvoiceId ?? "")
    const status = String(data.InvoiceStatus ?? data.Data?.InvoiceStatus ?? "").toUpperCase()
    if (!invoiceId) return new Response("OK", { status: 200 })

    // Same key as Laravel: <InvoiceId>_<STATUS>.
    const eventId = `myfatoorah:${invoiceId}_${status}`
    if (!(await isNewEvent("myfatoorah", eventId))) {
      return new Response("OK", { status: 200 })
    }
    await recordBillingEvent({
      gateway: "myfatoorah",
      eventId,
      eventType: status || "unknown",
      payload: data,
    })

    try {
      if (status === "PAID") await this.handleWebhookPaid(invoiceId)
      else if (status === "FAILED" || status === "EXPIRED") await this.handleWebhookFailed(invoiceId)
    } catch (e) {
      console.error("[myfatoorah-webhook] handler failed:", invoiceId, (e as Error).message)
      await releaseEvent("myfatoorah", eventId)
      return new Response("Handler error", { status: 500 })
    }
    return new Response("OK", { status: 200 })
  }

  /**
   * Re-read the invoice from MyFatoorah so an unsigned body can't move a
   * subscription on its own. A failed API call throws so the webhook answers 500
   * and the provider retries; a disagreeing status is ignored.
   */
  private async verifiedInvoice(invoiceId: string, expected: string[]): Promise<MfPaymentData | null> {
    const data = await this.getPaymentStatus(invoiceId, "InvoiceId")
    if (!data) throw new Error("GetPaymentStatus failed for webhook verification")
    const actual = String(data.InvoiceStatus ?? "").toUpperCase()
    if (!expected.includes(actual)) {
      console.warn("[myfatoorah-webhook] status mismatch, ignoring:", { invoiceId, actual, expected })
      return null
    }
    return data
  }

  /** MyFatoorahGateway::handleWebhookPaid. */
  private async handleWebhookPaid(invoiceId: string): Promise<void> {
    const data = await this.verifiedInvoice(invoiceId, ["PAID"])
    if (!data) return

    // Subscription already exists (fulfillCheckoutSession ran) → just flag it active.
    const existing = await updateSubscriptionByGatewayId("myfatoorah", invoiceId, { status: "active" })
    if (existing) return

    // Renewal invoices (DirectPayment) are recorded by chargeRecurring under their
    // own InvoiceId and must never create a second Subscription row.
    const renewal = await prisma.paymentTransaction.findFirst({
      where: { gateway: "myfatoorah", gateway_transaction_id: invoiceId },
      select: { id: true },
    })
    if (renewal) return

    // Initial invoice paid but the customer never came back to the CallBackUrl:
    // run the same activation the return URL would (UserDefinedField carries
    // uid/pid only on SendPayment invoices, so a renewal is a no-op here).
    const paid = extractMyFatoorahPaidDetails(data)
    const result = await this.activateFromPayment(data, paid.paymentId ?? invoiceId)
    if (!result.ok) console.warn("[myfatoorah-webhook] activation skipped:", invoiceId, result.error)
  }

  /** MyFatoorahGateway::handleWebhookFailed. */
  private async handleWebhookFailed(invoiceId: string): Promise<void> {
    const data = await this.verifiedInvoice(invoiceId, ["FAILED", "EXPIRED"])
    if (!data) return
    await updateSubscriptionByGatewayId("myfatoorah", invoiceId, { status: "past_due" })
  }

  /**
   * Charge the saved card token off-session (merchant-initiated renewal). Called by
   * the billing-charge-recurring scheduler. Port of MyFatoorahGateway::chargeRecurring.
   */
  async chargeRecurring(subscription: Subscription): Promise<OpResult> {
    if (!this.isConfigured()) return { ok: false, error: "MyFatoorah is not configured." }

    const meta = (subscription.gateway_metadata ?? {}) as Record<string, string | null>
    const cardToken = meta.card_token
    const currency = String(meta.currency || "KWD").toUpperCase()
    if (!cardToken) return { ok: false, error: "No saved card token for recurring charge." }

    const plan = await prisma.plan.findUnique({ where: { id: subscription.plan_id } })
    if (!plan) return { ok: false, error: "Plan not found." }

    const cycle: BillingCycle = subscription.billing_cycle === "year" ? "year" : "month"
    const priceCents = priceCentsForCycle(plan, cycle)
    if (priceCents === null || priceCents <= 0) {
      return { ok: false, error: "Plan has no price for this billing cycle." }
    }

    const user = await prisma.user.findUnique({ where: { id: subscription.user_id } })

    const { ok, json } = await this.post<Record<string, unknown> & { InvoiceId?: number | string }>(
      "/v2/DirectPayment",
      {
        InvoiceValue: majorAmount(priceCents, currency),
        CurrencyIso: currency,
        CustomerName: user?.name || "Customer",
        CustomerEmail: user?.email ?? "",
        CustomerCivilId: null,
        CustomerMobile: null,
        Language: "en",
        InitiatedBy: "Merchant",
        Token: cardToken,
        CallBackUrl: SUCCESS_URL,
        ErrorUrl: CANCEL_URL,
      }
    )
    if (!ok) {
      console.error("[myfatoorah] DirectPayment failed:", { subscription_id: subscription.id, body: json })
      return { ok: false, error: json.Message ?? "MyFatoorah recurring charge failed." }
    }

    const invoiceId = String(json.Data?.InvoiceId ?? "")

    // Laravel: an already-recorded InvoiceId returns ok without touching renews_at.
    const { created } = await recordTransaction({
      gateway: "myfatoorah",
      gatewayTransactionId: invoiceId || `mf_${Math.floor(Date.now() / 1000)}`,
      userId: subscription.user_id,
      subscriptionId: subscription.id,
      amountCents: priceCents,
      currencyCode: currency,
      status: "paid",
      payload: json.Data ?? {},
    })
    if (!created) return { ok: true, error: null }

    const updated = await prisma.subscription.update({
      where: { id: subscription.id },
      data: { renews_at: nextRenewal(cycle) },
    })
    await dispatchSubscriptionEvent("subscription.renewed", "myfatoorah", updated, {
      amount_cents: priceCents,
      currency,
    })
    return { ok: true, error: null }
  }

  async cancel(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "myfatoorah") return false

    // MyFatoorah MIT has no server-side subscription to cancel; stop scheduling
    // (MyFatoorahGateway::cancel).
    const wasLive = subscription.status !== "canceled"
    const updated = await prisma.subscription.update({
      where: { id: subscription.id },
      data: { status: "canceled", ends_at: new Date() },
    })
    // Laravel only dispatches SubscriptionCancelled from Stripe; the port sends
    // the cancellation mail from every gateway (guarded so it fires once).
    if (wasLive) await dispatchSubscriptionEvent("subscription.cancelled", "myfatoorah", updated)
    return true
  }

  /** MyFatoorahGateway::sync — GetPaymentStatus on the initial invoice. */
  async sync(subscription: Subscription): Promise<boolean> {
    if (subscription.gateway !== "myfatoorah" || !this.isConfigured()) return false

    const meta = (subscription.gateway_metadata ?? {}) as Record<string, string | null>
    const invoiceId = String(meta.invoice_id || subscription.gateway_subscription_id || "")
    if (!invoiceId) return false

    const data = await this.getPaymentStatus(invoiceId, "InvoiceId")
    if (!data) return false

    const status = String(data.InvoiceStatus ?? "").toUpperCase()
    const mapped =
      status === "PAID"
        ? "active"
        : status === "FAILED" || status === "EXPIRED"
          ? "canceled"
          : status === "PENDING"
            ? "incomplete"
            : subscription.status

    await prisma.subscription.update({
      where: { id: subscription.id },
      data: { status: mapped },
    })
    return true
  }

  async changePlan(
    subscription: Subscription,
    newPlan: Plan,
    cycle: BillingCycle
  ): Promise<OpResult> {
    if (subscription.gateway !== "myfatoorah") {
      return { ok: false, error: "Not a MyFatoorah subscription." }
    }

    // Apply on the next cycle: chargeRecurring reads the live plan price each run
    // (MyFatoorahGateway::changePlan).
    const updated = await prisma.subscription.update({
      where: { id: subscription.id },
      data: { plan_id: newPlan.id, billing_cycle: cycle },
    })
    if (subscription.plan_id !== newPlan.id) {
      await dispatchSubscriptionEvent("plan.changed", "myfatoorah", updated, {
        old_plan_id: subscription.plan_id,
        new_plan_id: newPlan.id,
      })
    }
    return { ok: true, error: null, subscription: updated }
  }

  async refund(transaction: PaymentTransaction): Promise<OpResult> {
    // MyFatoorah has no programmatic refund API for all regions; refunds must be
    // initiated from the MyFatoorah merchant dashboard (MyFatoorahGateway::refund).
    console.warn("[myfatoorah] refund must be initiated from the MyFatoorah dashboard:", {
      transaction_id: transaction.id,
    })
    return {
      ok: false,
      error: "MyFatoorah refunds must be processed from the MyFatoorah merchant dashboard.",
    }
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

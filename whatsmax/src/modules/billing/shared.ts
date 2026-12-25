import type { Plan, Prisma, Subscription } from "@prisma/client"
import { prisma } from "@/lib/db"
import type { BillingCycle, GatewayKey } from "./types"
import { notifySubscriptionEvent, type SubscriptionEventType } from "./notifier"
import { generateInvoicePdf } from "./invoice"

/**
 * Shared billing helpers reused by every gateway: webhook idempotency, the
 * subscription/transaction upsert, billing-event recording and price helpers.
 * This is the TS port of the logic spread across the Laravel gateways +
 * WebhookIdempotencyService, centralized so the 10 providers stay thin.
 */

// ── Idempotency ─────────────────────────────────────────────────────────────
// Mirrors src/modules/whatsapp/services/inbound.ts: a successful insert into
// inbound_webhook_events means the event is new; a unique-violation means we've
// already seen it. (provider, event_id) is unique in the schema.

/**
 * Returns true the first time an event id is seen for a provider, false on
 * duplicates. Pass a stable per-event id (the gateway's event id).
 */
export async function isNewEvent(provider: GatewayKey, eventId: string): Promise<boolean> {
  if (!eventId) return true
  try {
    await prisma.inboundWebhookEvent.create({
      data: { provider, event_id: eventId, received_at: new Date() },
    })
    return true
  } catch {
    return false // unique violation → already processed
  }
}

/**
 * Release a dedupe lock so the gateway can retry an event that failed to
 * process. Mirrors WebhookIdempotencyService::release.
 */
export async function releaseEvent(provider: GatewayKey, eventId: string): Promise<void> {
  if (!eventId) return
  try {
    await prisma.inboundWebhookEvent.deleteMany({
      where: { provider, event_id: eventId },
    })
  } catch {
    /* best-effort */
  }
}

// ── Billing event log ───────────────────────────────────────────────────────

/** Record a raw billing event for audit/debugging (billing_events table). */
export async function recordBillingEvent(params: {
  gateway: GatewayKey
  eventId?: string | null
  eventType: string
  payload: unknown
  error?: string | null
}): Promise<void> {
  try {
    await prisma.billingEvent.create({
      data: {
        gateway: params.gateway,
        event_id: params.eventId ?? null,
        event_type: params.eventType,
        payload: (params.payload ?? {}) as Prisma.InputJsonValue,
        processed_at: params.error ? null : new Date(),
        error: params.error ?? null,
      },
    })
  } catch {
    /* never let logging break webhook processing */
  }
}

// ── Domain events ───────────────────────────────────────────────────────────
// The Laravel app dispatches SubscriptionStarted / Renewed / Cancelled / Expired
// / PlanChanged, each with a listener that emails the subscriber and raises an
// in-app notification (AppServiceProvider.php:110-114). Here one call does both:
// it logs the billing_events row and hands off to the notifier.
//
// `extra` conventions (consumed by notifier.ts):
//   subscription.renewed → { amount_cents, currency }
//   plan.changed         → { old_plan_id, new_plan_id }

export type { SubscriptionEventType } from "./notifier"

export async function dispatchSubscriptionEvent(
  type: SubscriptionEventType,
  gateway: GatewayKey,
  subscription: Subscription,
  extra: Record<string, unknown> = {}
): Promise<void> {
  await recordBillingEvent({
    gateway,
    eventType: type,
    payload: {
      subscription_id: subscription.id,
      user_id: subscription.user_id,
      plan_id: subscription.plan_id,
      status: subscription.status,
      ...extra,
    },
  })
  // Never throws — a mail/notification outage must not fail a webhook.
  await notifySubscriptionEvent(type, subscription, extra)
}

// ── Subscription upsert ─────────────────────────────────────────────────────

export interface UpsertSubscriptionInput {
  gateway: GatewayKey
  gatewaySubscriptionId: string
  userId: number
  planId: number
  billingCycle: BillingCycle
  status: string
  startsAt?: Date | null
  endsAt?: Date | null
  renewsAt?: Date | null
  trialEndsAt?: Date | null
  /** Merged over the stored gateway_metadata (saved-card tokens must survive). */
  metadata?: Record<string, unknown> | null
}

const LIVE_STATUSES = ["active", "trialing"]

/**
 * Upsert a subscription keyed by (gateway, gateway_subscription_id) — the unique
 * pair in the schema. Returns the row and whether it was newly created so the
 * caller can fire SubscriptionStarted once.
 *
 * `ends_at`: every Laravel gateway writes `'ends_at' => null` when it
 * (re)activates a subscription, so a stale end date from an earlier
 * cancellation can't make effectiveSubscription() treat a paid-up subscription
 * as lapsed. When the caller omits `endsAt` and the new status is
 * active/trialing it is therefore cleared; for any other status it is kept.
 */
export async function upsertSubscription(
  input: UpsertSubscriptionInput
): Promise<{ subscription: Subscription; created: boolean }> {
  const existing = await prisma.subscription.findFirst({
    where: {
      gateway: input.gateway,
      gateway_subscription_id: input.gatewaySubscriptionId,
    },
  })

  if (existing) {
    const subscription = await prisma.subscription.update({
      where: { id: existing.id },
      data: {
        user_id: input.userId,
        plan_id: input.planId,
        billing_cycle: input.billingCycle,
        status: input.status,
        starts_at: input.startsAt ?? existing.starts_at,
        ends_at:
          input.endsAt !== undefined
            ? input.endsAt
            : LIVE_STATUSES.includes(input.status)
              ? null
              : existing.ends_at,
        renews_at: input.renewsAt ?? existing.renews_at,
        trial_ends_at: input.trialEndsAt ?? existing.trial_ends_at,
        gateway_metadata: mergeMetadata(existing.gateway_metadata, input.metadata),
      },
    })
    return { subscription, created: false }
  }

  const subscription = await prisma.subscription.create({
    data: {
      user_id: input.userId,
      plan_id: input.planId,
      billing_cycle: input.billingCycle,
      status: input.status,
      starts_at: input.startsAt ?? new Date(),
      ends_at: input.endsAt ?? null,
      gateway: input.gateway,
      gateway_subscription_id: input.gatewaySubscriptionId,
      renews_at: input.renewsAt ?? null,
      trial_ends_at: input.trialEndsAt ?? null,
      gateway_metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  })
  return { subscription, created: true }
}

/** Shallow-merge new gateway metadata over the stored JSON (array_merge parity). */
export function mergeMetadata(
  existing: unknown,
  incoming: Record<string, unknown> | null | undefined
): Prisma.InputJsonValue | undefined {
  const base =
    existing && typeof existing === "object" && !Array.isArray(existing)
      ? (existing as Record<string, unknown>)
      : {}
  if (!incoming) return Object.keys(base).length ? (base as Prisma.InputJsonValue) : undefined
  return { ...base, ...incoming } as Prisma.InputJsonValue
}

/** Update an existing subscription's status/dates by gateway subscription id. */
export async function updateSubscriptionByGatewayId(
  gateway: GatewayKey,
  gatewaySubscriptionId: string,
  data: Partial<{
    status: string
    endsAt: Date | null
    renewsAt: Date | null
    trialEndsAt: Date | null
  }>
): Promise<Subscription | null> {
  const sub = await prisma.subscription.findFirst({
    where: { gateway, gateway_subscription_id: gatewaySubscriptionId },
  })
  if (!sub) return null
  return prisma.subscription.update({
    where: { id: sub.id },
    data: {
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.endsAt !== undefined ? { ends_at: data.endsAt } : {}),
      ...(data.renewsAt !== undefined ? { renews_at: data.renewsAt } : {}),
      ...(data.trialEndsAt !== undefined ? { trial_ends_at: data.trialEndsAt } : {}),
    },
  })
}

// ── Payment transaction upsert ──────────────────────────────────────────────

export interface RecordTransactionInput {
  gateway: GatewayKey
  gatewayTransactionId: string
  userId?: number | null
  subscriptionId?: number | null
  amountCents: number
  currencyCode?: string | null
  status?: string
  payload?: unknown
}

/**
 * Record a payment transaction, deduped by the (gateway, gateway_transaction_id)
 * unique pair. Returns the row, or null if it already existed (no double charge
 * record). Mirrors the Laravel `PaymentTransaction::where(...)->exists()` guard.
 *
 * A newly recorded PAID transaction also gets its invoice PDF generated and
 * `invoice_path` written — the `generateInvoicePdf($transaction)` call every
 * Laravel gateway makes right after PaymentTransaction::create.
 */
export async function recordTransaction(
  input: RecordTransactionInput
): Promise<{ transaction: import("@prisma/client").PaymentTransaction | null; created: boolean }> {
  const existing = await prisma.paymentTransaction.findFirst({
    where: {
      gateway: input.gateway,
      gateway_transaction_id: input.gatewayTransactionId,
    },
  })
  if (existing) return { transaction: existing, created: false }

  try {
    const transaction = await prisma.paymentTransaction.create({
      data: {
        user_id: input.userId ?? null,
        subscription_id: input.subscriptionId ?? null,
        gateway: input.gateway,
        gateway_transaction_id: input.gatewayTransactionId,
        amount_cents: input.amountCents,
        currency_code: input.currencyCode ?? null,
        status: input.status ?? "paid",
        payload: (input.payload ?? {}) as Prisma.InputJsonValue,
      },
    })
    if (transaction.status === "paid") {
      const pdf = await generateInvoicePdf(transaction.id)
      if (pdf) transaction.invoice_path = `invoices/${transaction.id}.pdf`
    }
    return { transaction, created: true }
  } catch {
    // Lost a race to the webhook/return-url duplicate — treat as already recorded.
    return { transaction: null, created: false }
  }
}

/** Has this subscription already recorded a paid transaction? (renewal detection) */
export async function hasPaidTransaction(
  gateway: GatewayKey,
  subscriptionId: number
): Promise<boolean> {
  const count = await prisma.paymentTransaction.count({
    where: { gateway, subscription_id: subscriptionId, status: "paid" },
  })
  return count > 0
}

// ── Price / currency helpers ────────────────────────────────────────────────

/** Price in cents for a plan + billing cycle (mirrors Plan::priceCentsForCycle). */
export function priceCentsForCycle(plan: Plan, cycle: BillingCycle): number | null {
  if (cycle === "year") return plan.yearly_price_cents ?? null
  return plan.monthly_price_cents ?? plan.price_cents
}

/** Format cents in a currency for display (e.g. 1999, "USD" → "$19.99"). */
export function formatMoney(cents: number, currency?: string | null): string {
  const code = (currency || "USD").toUpperCase()
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: code }).format(
      (cents || 0) / 100
    )
  } catch {
    return `${((cents || 0) / 100).toFixed(2)} ${code}`
  }
}

/** Normalize a status string to lower-case (gateways report mixed case). */
export function normStatus(s: string | null | undefined): string {
  return (s ?? "").toLowerCase()
}

// ── Currency / amount helpers ─────────────────────────────────────────────────

/** Currencies whose minor unit is 1/1000 (fils) rather than 1/100 (cents). */
const THREE_DECIMAL_CURRENCIES = ["KWD", "BHD", "OMR", "JOD", "TND", "LYD"]

/**
 * Convert a minor-unit amount (the `amount_cents` convention) to the gateway's
 * major-unit amount, respecting 3-decimal GCC currencies. Mirrors the
 * majorAmount()/currencyDecimals() helpers in the Laravel Tap/MyFatoorah gateways.
 */
export function majorAmount(cents: number, currency: string): number {
  const decimals = THREE_DECIMAL_CURRENCIES.includes((currency || "").toUpperCase()) ? 3 : 2
  const factor = Math.pow(10, decimals)
  return Math.round((cents / 100) * factor) / factor
}

// ── Refund helper ─────────────────────────────────────────────────────────────

/**
 * Mark a payment transaction refunded after a successful gateway refund. Mirrors
 * the `$transaction->update([...])` block every Laravel gateway runs on success.
 */
export async function markTransactionRefunded(
  transactionId: number,
  refundedCents: number
): Promise<void> {
  await prisma.paymentTransaction.update({
    where: { id: transactionId },
    data: { refunded_at: new Date(), refunded_cents: refundedCents, status: "refunded" },
  })
}

// ── Checkout return replay protection ────────────────────────────────────────

/**
 * Claim a checkout success URL so it can be fulfilled exactly once.
 *
 * The URL the gateway redirects to carries only a session/payment id, and the
 * customer keeps it in their history. Re-opening it used to re-run activation:
 * a subscription cancelled or downgraded since would come back to life, and a
 * renewal date recomputed from "now" moved the next charge out for free.
 *
 * Returns true for the caller that claimed it. The unique key does the work, so
 * two concurrent returns (page + fulfil endpoint) cannot both claim.
 */
export async function claimCheckoutFulfilment(
  gateway: GatewayKey,
  sessionId: string,
  userId?: number | null
): Promise<boolean> {
  try {
    await prisma.checkoutFulfilment.create({
      data: { gateway, session_id: sessionId, user_id: userId ?? null },
    })
    return true
  } catch {
    // Unique violation: already fulfilled.
    return false
  }
}

/** Release a claim when activation failed, so a genuine retry can still run. */
export async function releaseCheckoutFulfilment(
  gateway: GatewayKey,
  sessionId: string
): Promise<void> {
  await prisma.checkoutFulfilment
    .deleteMany({ where: { gateway, session_id: sessionId } })
    .catch(() => undefined)
}

/**
 * The checkout belongs to the signed-in user.
 *
 * A session id is a bearer string: whoever holds it could otherwise fulfil it
 * from their own account. Fulfilment is only accepted when the gateway's own
 * metadata names the user who is asking.
 */
export function checkoutBelongsToUser(
  metadataUserId: number,
  expectedUserId: number | null | undefined
): boolean {
  if (!expectedUserId) return true // server-side paths (webhooks) have no session
  return metadataUserId === expectedUserId
}

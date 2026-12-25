import type { Subscription } from "@prisma/client"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { notifyUsers } from "@/lib/notifications"
import { sendTemplatedMail } from "@/lib/mail-templates"

/**
 * Subscription lifecycle emails + in-app notifications — the port of the five
 * Laravel listeners wired in AppServiceProvider (SendSubscriptionStarted /
 * Renewed / Cancelled / Expired Notification, SendPlanChangedNotification) and
 * of StripeGateway::handleInvoicePaymentFailed's mail + member notification.
 *
 * Each listener does two independent things, both best-effort: a templated
 * email to the subscriber (MailService::sendWithTemplate — not preference
 * gated) and a database/broadcast notification. Nothing here may throw: a mail
 * outage must never fail the webhook that recorded the payment.
 */

export type SubscriptionEventType =
  | "subscription.started"
  | "subscription.renewed"
  | "subscription.cancelled"
  | "subscription.expired"
  | "plan.changed"

const APP_URL = (env.appUrl || "http://localhost:3000").replace(/\/$/, "")
const BILLING_URL = `${APP_URL}/app/billing`

/** Carbon `M j, Y` → "Sep 18, 2026". */
export function formatEventDate(date: Date | null | undefined): string | null {
  if (!date) return null
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

/** number_format($cents / 100, 2) */
export function formatEventAmount(cents: number): string {
  return ((cents || 0) / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export interface LifecycleMessage {
  /** Email template slug (prisma/seed.ts) — identical to the notification type key. */
  template: string
  mailVars: Record<string, string | number | null>
  /** Laravel notification `toArray()` payload. */
  data: Record<string, unknown>
}

/**
 * Pure builder: the template variables and notification payload Laravel sends
 * for an event. Separated from I/O so it can be unit-tested.
 */
export function buildLifecycleMessage(
  type: SubscriptionEventType,
  ctx: {
    userName: string
    planName: string
    oldPlanName?: string | null
    billingCycle?: string | null
    startsAt?: Date | null
    endsAt?: Date | null
    renewsAt?: Date | null
    amountCents?: number | null
    currency?: string | null
  }
): LifecycleMessage {
  const base = { app_name: env.appName, user_name: ctx.userName }
  switch (type) {
    case "subscription.started": {
      const cycle = ctx.billingCycle || "month"
      return {
        template: "subscription_started",
        mailVars: {
          ...base,
          plan_name: ctx.planName,
          billing_cycle: cycle,
          starts_at: formatEventDate(ctx.startsAt) ?? formatEventDate(new Date()),
        },
        data: {
          type: "subscription_started",
          title: "Subscription started",
          plan_name: ctx.planName,
          billing_cycle: cycle,
          message: `Your ${ctx.planName} subscription is now active.`,
          url: BILLING_URL,
        },
      }
    }
    case "subscription.renewed": {
      const amount = formatEventAmount(ctx.amountCents ?? 0)
      const currency = (ctx.currency || "USD").toUpperCase()
      const nextRenewal = formatEventDate(ctx.renewsAt)
      return {
        template: "subscription_renewed",
        mailVars: {
          ...base,
          plan_name: ctx.planName,
          amount,
          currency,
          next_renewal: nextRenewal ?? "—",
        },
        data: {
          type: "subscription_renewed",
          title: "Subscription renewed",
          plan_name: ctx.planName,
          amount,
          currency,
          next_renewal: nextRenewal,
          message: `Your ${ctx.planName} subscription has been renewed.`,
          url: BILLING_URL,
        },
      }
    }
    case "subscription.cancelled": {
      const endsAt = formatEventDate(ctx.endsAt)
      return {
        template: "subscription_cancelled",
        mailVars: { ...base, plan_name: ctx.planName, ends_at: endsAt ?? "immediately" },
        data: {
          type: "subscription_cancelled",
          title: "Subscription cancelled",
          plan_name: ctx.planName,
          ends_at: endsAt,
          message: `Your ${ctx.planName} subscription has been cancelled.`,
          url: BILLING_URL,
        },
      }
    }
    case "subscription.expired":
      return {
        template: "subscription_expired",
        mailVars: { ...base, plan_name: ctx.planName, billing_url: BILLING_URL },
        data: {
          type: "subscription_expired",
          title: "Subscription expired",
          plan_name: ctx.planName,
          message: `Your ${ctx.planName} subscription has expired.`,
          url: BILLING_URL,
        },
      }
    case "plan.changed": {
      const oldPlan = ctx.oldPlanName || "your previous plan"
      return {
        template: "plan_changed",
        mailVars: { ...base, old_plan: oldPlan, new_plan: ctx.planName, billing_url: BILLING_URL },
        data: {
          type: "plan_changed",
          title: "Plan changed",
          old_plan_name: oldPlan,
          new_plan_name: ctx.planName,
          message: `Your plan has changed from ${oldPlan} to ${ctx.planName}.`,
          url: BILLING_URL,
        },
      }
    }
  }
}

/**
 * Send the lifecycle email + notification for a subscription event.
 * `extra` carries the event-specific fields the gateways already pass to
 * dispatchSubscriptionEvent: `amount_cents` + `currency` (renewed) and
 * `old_plan_id` (plan.changed).
 */
export async function notifySubscriptionEvent(
  type: SubscriptionEventType,
  subscription: Subscription,
  extra: Record<string, unknown> = {}
): Promise<void> {
  try {
    const [user, plan] = await Promise.all([
      prisma.user.findUnique({
        where: { id: subscription.user_id },
        select: { id: true, name: true, email: true },
      }),
      prisma.plan.findUnique({ where: { id: subscription.plan_id }, select: { name: true } }),
    ])
    if (!user || !plan) return

    let oldPlanName: string | null = null
    const oldPlanId = Number(extra.old_plan_id ?? 0)
    if (type === "plan.changed" && oldPlanId > 0) {
      const old = await prisma.plan.findUnique({ where: { id: oldPlanId }, select: { name: true } })
      oldPlanName = old?.name ?? null
    }

    const msg = buildLifecycleMessage(type, {
      userName: user.name,
      planName: plan.name,
      oldPlanName,
      billingCycle: subscription.billing_cycle,
      startsAt: subscription.starts_at,
      endsAt: subscription.ends_at,
      renewsAt: subscription.renews_at,
      amountCents: Number(extra.amount_cents ?? 0),
      currency: String(extra.currency ?? extra.currency_code ?? "USD"),
    })

    if (user.email) await sendTemplatedMail(msg.template, user.email, msg.mailVars)
    await notifyUsers([user.id], String(msg.data.type), msg.data, { push: true })
  } catch (e) {
    console.warn(`[billing] ${type} notification failed:`, (e as Error).message)
  }
}

/**
 * Payment failed (dunning) — email the account owner and notify every member of
 * the owner's workspace with Laravel's `billing_failed` type
 * (BillingPaymentFailedNotification). Mirrors
 * StripeGateway::handleInvoicePaymentFailed; the other gateways that report a
 * failed renewal call it too.
 */
export async function notifyPaymentFailed(
  subscription: Subscription,
  invoiceId: string,
  amountCents: number,
  currency: string
): Promise<void> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: subscription.user_id },
      select: { id: true, name: true, email: true },
    })
    if (!user) return

    const amount = formatEventAmount(amountCents)
    const code = (currency || "USD").toUpperCase()

    if (user.email) {
      await sendTemplatedMail("payment_failed", user.email, {
        app_name: env.appName,
        user_name: user.name,
        amount,
        currency: code,
        billing_url: BILLING_URL,
      })
    }

    const workspace = await prisma.workspace.findFirst({
      where: { owner_id: subscription.user_id },
      select: { id: true },
    })
    const members = workspace
      ? await prisma.user.findMany({ where: { workspace_id: workspace.id }, select: { id: true } })
      : []
    const ids = members.length > 0 ? members.map((m) => m.id) : [user.id]

    await notifyUsers(
      ids,
      "billing_failed",
      {
        type: "billing_failed",
        title: "Payment failed",
        invoice_id: invoiceId || "unknown",
        amount,
        currency: code,
        message: `We could not process your payment of ${code} ${amount}.`,
        url: BILLING_URL,
      },
      { push: true }
    )
  } catch (e) {
    console.warn("[billing] payment-failed notification failed:", (e as Error).message)
  }
}

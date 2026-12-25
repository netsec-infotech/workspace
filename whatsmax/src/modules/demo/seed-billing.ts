import type { Prisma, PrismaClient } from "@prisma/client"
import { dayAt, dayStart, fakeId, type Rand } from "./support"

/**
 * The demo tenant's own billing: a Pro subscription that started after the
 * trial, the four monthly charges since, the failed-then-retried one, and the
 * coupon/tax catalogue behind them.
 *
 * Amounts are arithmetic, not decoration:
 *   amount_cents = plan price − coupon discount + tax_amount_cents
 * so an invoice line adds up and the revenue chart sums the same figures a
 * reader would get with a calculator.
 */

export const COUPONS = [
  {
    code: "WELCOME20",
    kind: "percent" as const,
    amount: 20,
    duration: "once" as const,
    max_redemptions: 500,
    enabled: true,
    expiresDaysAhead: 90,
  },
  {
    code: "SPRING50",
    kind: "percent" as const,
    amount: 50,
    duration: "repeating" as const,
    duration_in_months: 3,
    max_redemptions: 200,
    enabled: false,
    expiresDaysAhead: -40,
  },
  {
    code: "FLAT10",
    kind: "fixed" as const,
    amount: 1000,
    duration: "once" as const,
    max_redemptions: null,
    enabled: true,
    expiresDaysAhead: 180,
  },
  {
    code: "BLACKFRIDAY30",
    kind: "percent" as const,
    amount: 30,
    duration: "once" as const,
    max_redemptions: 1000,
    enabled: true,
    expiresDaysAhead: 68,
  },
]

const TAX_RATES = [
  { name: "UK VAT", country: "GB", region: null, percentage: "20.00", inclusive: false, enabled: true },
  { name: "Germany VAT", country: "DE", region: null, percentage: "19.00", inclusive: false, enabled: true },
  { name: "France TVA", country: "FR", region: null, percentage: "20.00", inclusive: false, enabled: true },
  { name: "Australia GST", country: "AU", region: null, percentage: "10.00", inclusive: true, enabled: true },
  {
    name: "California Sales Tax",
    country: "US",
    region: "CA",
    percentage: "8.63",
    inclusive: false,
    // SaaS is not taxable in California — the row exists, switched off.
    enabled: false,
  },
]

const GATEWAYS = ["stripe", "paypal", "razorpay", "paddle", "iyzico", "flutterwave"] as const

export interface DemoBilling {
  subscriptionId: number
  planId: number
  couponIds: Record<string, number>
}

export async function seedBilling(
  prisma: PrismaClient,
  ownerId: number,
  clientId: number,
  signupDaysAgo: number,
  rand: Rand
): Promise<DemoBilling> {
  // ── Catalogue ─────────────────────────────────────────────────────────────
  const couponIds: Record<string, number> = {}
  for (const c of COUPONS) {
    const row = await prisma.coupon.upsert({
      where: { code: c.code },
      create: {
        code: c.code,
        kind: c.kind,
        amount: c.amount,
        duration: c.duration,
        duration_in_months: c.duration === "repeating" ? c.duration_in_months : null,
        max_redemptions: c.max_redemptions,
        times_redeemed: 0,
        enabled: c.enabled,
        expires_at: dayAt(-c.expiresDaysAhead, 23, 59),
      },
      update: {},
      select: { id: true },
    })
    couponIds[c.code] = row.id
  }

  for (const t of TAX_RATES) {
    const existing = await prisma.taxRate.findFirst({
      where: { name: t.name, country: t.country },
      select: { id: true },
    })
    if (!existing) await prisma.taxRate.create({ data: t })
  }

  // Gateway rows so Admin → Payment Gateways lists every integration. They are
  // left DISABLED with no credentials on purpose: a demo must never present a
  // checkout that would post a real charge to somebody's account.
  for (const gateway of GATEWAYS) {
    await prisma.paymentGatewayConfig.upsert({
      where: { gateway },
      create: { gateway, test_mode: true, enabled: false },
      update: {},
    })
  }

  // ── The demo tenant's subscription ────────────────────────────────────────
  const plan = await prisma.plan.findUnique({ where: { slug: "pro" } })
  if (!plan) throw new Error("Plan 'pro' missing — run the plan seeder first.")
  const monthlyCents = plan.monthly_price_cents ?? plan.price_cents

  const existing = await prisma.subscription.findFirst({ where: { user_id: ownerId } })
  if (existing) {
    return { subscriptionId: existing.id, planId: plan.id, couponIds }
  }

  const startsAt = dayStart(signupDaysAgo)
  const trialEndsAt = dayStart(signupDaysAgo - 14)
  // Charges every 30 days from the end of the trial: 118, 88, 58, 28 days ago.
  const chargeOffsets = [118, 88, 58, 28]
  const renewsAt = dayStart(chargeOffsets[chargeOffsets.length - 1] - 30)

  const subscription = await prisma.subscription.create({
    data: {
      user_id: ownerId,
      plan_id: plan.id,
      status: "active",
      billing_cycle: "month",
      starts_at: startsAt,
      ends_at: null,
      gateway: "stripe",
      gateway_subscription_id: `sub_${fakeId(rand, 24)}`,
      gateway_metadata: {
        customer: `cus_${fakeId(rand, 14)}`,
        price: `price_${fakeId(rand, 14)}`,
        collection_method: "charge_automatically",
      } as Prisma.InputJsonValue,
      renews_at: renewsAt,
      trial_ends_at: trialEndsAt,
      created_at: startsAt,
    },
  })

  // ── Charges ───────────────────────────────────────────────────────────────
  let welcomeRedemptions = 0
  for (const [index, daysAgo] of chargeOffsets.entries()) {
    // The first invoice carries WELCOME20 (20% off, once).
    const discountCents = index === 0 ? Math.round(monthlyCents * 0.2) : 0
    const taxCents = 0 // US customer, SaaS is not taxable in California.
    const amountCents = monthlyCents - discountCents + taxCents
    const at = dayAt(daysAgo, 6, 12)
    if (discountCents > 0) welcomeRedemptions++

    // The third invoice was declined and retried successfully the next day.
    if (index === 2) {
      await prisma.paymentTransaction.create({
        data: {
          subscription_id: subscription.id,
          user_id: ownerId,
          gateway: "stripe",
          gateway_transaction_id: `pi_${fakeId(rand, 24)}`,
          amount_cents: amountCents,
          currency_code: "USD",
          status: "failed",
          tax_amount_cents: taxCents,
          payload: {
            failure_code: "card_declined",
            failure_message: "Your card was declined.",
            invoice: `in_${fakeId(rand, 20)}`,
          } as Prisma.InputJsonValue,
          created_at: at,
        },
      })
    }

    await prisma.paymentTransaction.create({
      data: {
        subscription_id: subscription.id,
        user_id: ownerId,
        coupon_id: discountCents > 0 ? couponIds.WELCOME20 : null,
        gateway: "stripe",
        gateway_transaction_id: `pi_${fakeId(rand, 24)}`,
        amount_cents: amountCents,
        currency_code: "USD",
        status: "succeeded",
        tax_amount_cents: taxCents,
        payload: {
          invoice: `in_${fakeId(rand, 20)}`,
          plan: plan.slug,
          period: "month",
          subtotal_cents: monthlyCents,
          discount_cents: discountCents,
          tax_cents: taxCents,
          total_cents: amountCents,
          ...(discountCents > 0 ? { coupon: "WELCOME20" } : {}),
        } as Prisma.InputJsonValue,
        created_at: index === 2 ? dayAt(daysAgo - 1, 6, 14) : at,
      },
    })
  }

  if (welcomeRedemptions > 0) {
    await prisma.coupon.update({
      where: { id: couponIds.WELCOME20 },
      data: { times_redeemed: { increment: welcomeRedemptions } },
    })
  }

  void clientId
  return { subscriptionId: subscription.id, planId: plan.id, couponIds }
}

import type { ClientSubscription, Plan, Subscription, User } from "@prisma/client"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import type { BillingCycle } from "./types"
import { priceCentsForCycle, formatMoney } from "./shared"
import { convertCents, formatCents, type CurrencyTable } from "./currency"

/**
 * Billing read-model service — the page-data queries for the pricing,
 * subscription and billing pages. Ports the serialization from the Laravel
 * PricingController / SubscriptionController / Client\BillingController.
 */

const ACTIVE_STATUSES = ["active", "trialing"]

function subIsActive(sub: Subscription): boolean {
  if (!ACTIVE_STATUSES.includes(sub.status)) return false
  // A subscription left active past its ends_at must not keep granting access.
  return sub.ends_at === null || sub.ends_at.getTime() > Date.now()
}

/**
 * The user's effective subscription: an admin-assigned ClientSubscription takes
 * precedence, otherwise the user's own latest active/trialing Subscription.
 * Mirrors User::effectiveSubscription().
 */
export async function effectiveSubscription(
  user: User
): Promise<
  | { kind: "user"; subscription: Subscription; plan: Plan }
  | { kind: "client"; subscription: ClientSubscription; plan: Plan }
  | null
> {
  if (user.client_id) {
    const cs = await prisma.clientSubscription.findFirst({
      where: { client_id: user.client_id, status: "active" },
      orderBy: { id: "desc" },
      include: { plan: true },
    })
    if (cs && (cs.ends_at === null || cs.ends_at.getTime() > Date.now())) {
      return { kind: "client", subscription: cs, plan: cs.plan }
    }
  }

  const sub = await prisma.subscription.findFirst({
    where: { user_id: user.id, status: { in: ACTIVE_STATUSES } },
    orderBy: { id: "desc" },
    include: { plan: true },
  })
  if (sub && subIsActive(sub)) {
    return { kind: "user", subscription: sub, plan: sub.plan }
  }
  return null
}

// ── Pricing ──────────────────────────────────────────────────────────────────

export interface PricingPlan {
  id: number
  name: string
  slug: string
  description: string | null
  monthly_price_cents: number | null
  yearly_price_cents: number | null
  /** Converted to the display currency (CurrencyService::formatConverted). */
  monthly_price_display: string | null
  yearly_price_display: string | null
  features: string[]
  limits: Record<string, number | null>
  white_label_enabled: boolean
  popular: boolean
  featured: boolean
  is_free: boolean
  trial_days: number
}

/** Enabled currencies keyed by code (the Currency table CurrencyService reads). */
export async function loadCurrencyTable(): Promise<{
  table: CurrencyTable
  defaultCode: string | null
}> {
  let rows: { code: string; symbol: string; decimals: number; exchange_rate: unknown; is_default: boolean; enabled: boolean }[] = []
  try {
    rows = await prisma.currency.findMany({ where: { enabled: true } })
  } catch {
    rows = []
  }
  const table: CurrencyTable = {}
  for (const r of rows) {
    table[r.code.toUpperCase()] = {
      code: r.code.toUpperCase(),
      symbol: r.symbol,
      decimals: r.decimals,
      exchange_rate: Number(r.exchange_rate),
      enabled: r.enabled,
    }
  }
  const defaultCode = rows.find((r) => r.is_default)?.code.toUpperCase() ?? null
  return { table, defaultCode }
}

/**
 * PricingController::index display-currency resolution:
 * user.display_currency → workspace.currency_code → session (cookie) → default.
 * `cookieValue` is the `display_currency` cookie the PUT /currency endpoint sets
 * for guests.
 */
export async function resolveDisplayCurrency(
  user: Pick<User, "display_currency" | "workspace_id"> | null,
  cookieValue?: string | null
): Promise<{ code: string | null; table: CurrencyTable }> {
  const { table, defaultCode } = await loadCurrencyTable()
  const enabled = (code: string | null | undefined) =>
    code && table[code.toUpperCase()] ? code.toUpperCase() : null

  let code = enabled(user?.display_currency)
  if (!code && user?.workspace_id) {
    const ws = await prisma.workspace.findUnique({
      where: { id: user.workspace_id },
      select: { currency_code: true },
    })
    code = enabled(ws?.currency_code)
  }
  if (!code) code = enabled(cookieValue)
  if (!code) code = defaultCode
  return { code, table }
}

/** Format a plan price in the display currency; falls back to Intl when the Currency table is empty. */
function displayPrice(
  table: CurrencyTable,
  cents: number,
  planCurrency: string,
  displayCode: string | null
): string {
  const target = displayCode ?? planCurrency
  if (table[target.toUpperCase()]) {
    return formatCents(table, convertCents(table, cents, planCurrency, target), target)
  }
  return formatMoney(cents, planCurrency)
}

export async function listPricingPlans(displayCurrency?: {
  code: string | null
  table: CurrencyTable
}): Promise<PricingPlan[]> {
  const plans = await prisma.plan.findMany({
    where: { enabled: true },
    orderBy: { sort_order: "asc" },
  })
  const display = displayCurrency ?? { code: null, table: {} }
  return plans.map((plan) => {
    const monthly = priceCentsForCycle(plan, "month")
    const yearly = priceCentsForCycle(plan, "year")
    const features = Array.isArray(plan.features) ? (plan.features as unknown[]) : []
    const limits =
      plan.limits && typeof plan.limits === "object" && !Array.isArray(plan.limits)
        ? (plan.limits as Record<string, number | null>)
        : {}
    const currency = (plan.currency_code || "USD").toUpperCase()
    return {
      id: plan.id,
      name: plan.name,
      slug: plan.slug,
      description: plan.description,
      monthly_price_cents: monthly,
      yearly_price_cents: yearly,
      monthly_price_display:
        monthly !== null ? displayPrice(display.table, monthly, currency, display.code) : null,
      yearly_price_display:
        yearly !== null ? displayPrice(display.table, yearly, currency, display.code) : null,
      features: features.filter((f): f is string => typeof f === "string"),
      limits,
      white_label_enabled: plan.white_label_enabled,
      popular: plan.popular,
      featured: plan.featured,
      is_free: (monthly ?? 0) === 0 && (yearly ?? 0) === 0,
      trial_days: plan.trial_days,
    }
  })
}

// ── Billing transactions ─────────────────────────────────────────────────────

export interface TransactionRow {
  id: number
  amount_cents: number
  currency_code: string | null
  status: string
  gateway: string
  created_at: string
  refunded_cents: number | null
  refunded_at: string | null
  invoice_url: string | null
  plan: { name: string } | null
}

export interface TransactionPage {
  data: TransactionRow[]
  page: number
  per_page: number
  total: number
  last_page: number
}

function serializeTransaction(t: {
  id: number
  amount_cents: number
  currency_code: string | null
  status: string
  gateway: string
  created_at: Date
  refunded_cents: number | null
  refunded_at: Date | null
  subscription: { plan: { name: string } | null } | null
}): TransactionRow {
  return {
    id: t.id,
    amount_cents: t.amount_cents,
    currency_code: t.currency_code,
    status: t.status,
    gateway: t.gateway,
    created_at: t.created_at.toISOString(),
    refunded_cents: t.refunded_cents,
    refunded_at: t.refunded_at?.toISOString() ?? null,
    // Laravel gates the link on invoice_path, which every gateway now writes on
    // payment; the download route regenerates on demand so older rows work too.
    invoice_url: `/api/app/billing/invoice/${t.id}`,
    plan: t.subscription?.plan ? { name: t.subscription.plan.name } : null,
  }
}

const TX_INCLUDE = { subscription: { include: { plan: { select: { name: true } } } } } as const

/** Latest N transactions (SubscriptionController::show → limit(10)). */
export async function listUserTransactions(userId: number, limit = 10): Promise<TransactionRow[]> {
  const txns = await prisma.paymentTransaction.findMany({
    where: { user_id: userId },
    orderBy: { created_at: "desc" },
    take: limit,
    include: TX_INCLUDE,
  })
  return txns.map(serializeTransaction)
}

/** Paginated history (Client\BillingController::index → paginate(20)). */
export async function paginateUserTransactions(
  userId: number,
  page = 1,
  perPage = 20
): Promise<TransactionPage> {
  const safePage = Math.max(1, Math.floor(page) || 1)
  const [total, txns] = await Promise.all([
    prisma.paymentTransaction.count({ where: { user_id: userId } }),
    prisma.paymentTransaction.findMany({
      where: { user_id: userId },
      orderBy: { created_at: "desc" },
      skip: (safePage - 1) * perPage,
      take: perPage,
      include: TX_INCLUDE,
    }),
  ])
  return {
    data: txns.map(serializeTransaction),
    page: safePage,
    per_page: perPage,
    total,
    last_page: Math.max(1, Math.ceil(total / perPage)),
  }
}

// ── Coupons ──────────────────────────────────────────────────────────────────

export interface CouponResult {
  valid: boolean
  message?: string
  kind?: string
  amount?: number
  duration?: string
  discount_cents?: number
}

/** Coupon::discountCents — percent of the price, or a fixed amount capped at the price. */
export function couponDiscountCents(kind: string, amount: number, priceCents: number): number {
  if (priceCents <= 0) return 0
  if (kind === "percent") return Math.round(priceCents * (amount / 100))
  return Math.min(amount, priceCents)
}

/** Validate a coupon code against an optional plan + price. Mirrors couponCheck + discountCents. */
export async function validateCoupon(
  code: string,
  planId?: number | null,
  priceCents?: number | null
): Promise<CouponResult> {
  const coupon = await prisma.coupon.findUnique({ where: { code } })
  if (!coupon) return { valid: false, message: "Invalid or expired coupon code." }

  // isValid(): enabled, not expired, not over max redemptions.
  if (!coupon.enabled) return { valid: false, message: "Invalid or expired coupon code." }
  if (coupon.expires_at && coupon.expires_at.getTime() < Date.now()) {
    return { valid: false, message: "Invalid or expired coupon code." }
  }
  if (coupon.max_redemptions && coupon.times_redeemed >= coupon.max_redemptions) {
    return { valid: false, message: "Invalid or expired coupon code." }
  }

  const appliesTo = Array.isArray(coupon.applies_to_plan_ids)
    ? (coupon.applies_to_plan_ids as unknown[]).map(Number)
    : []
  if (appliesTo.length > 0) {
    if (!planId || !appliesTo.includes(planId)) {
      return { valid: false, message: "This coupon does not apply to the selected plan." }
    }
  }

  const discountCents =
    priceCents != null ? couponDiscountCents(coupon.kind, coupon.amount, priceCents) : undefined

  return {
    valid: true,
    kind: coupon.kind,
    amount: coupon.amount,
    duration: coupon.duration,
    discount_cents: discountCents,
  }
}

// ── Checkout summary (order summary on /app/checkout) ─────────────────────────

export interface CheckoutSummary {
  plan: {
    id: number
    name: string
    slug: string
    description: string | null
    trial_days: number
    features: string[]
  }
  cycle: BillingCycle
  price_cents: number
  currency_code: string
  price_display: string
}

export async function buildCheckoutSummary(
  slug: string,
  cycle: BillingCycle
): Promise<CheckoutSummary | null> {
  const plan = await prisma.plan.findFirst({ where: { slug, enabled: true } })
  if (!plan) return null
  const priceCents = priceCentsForCycle(plan, cycle)
  if (priceCents === null) return null
  const features = Array.isArray(plan.features) ? (plan.features as unknown[]) : []
  return {
    plan: {
      id: plan.id,
      name: plan.name,
      slug: plan.slug,
      description: plan.description,
      trial_days: plan.trial_days,
      features: features.filter((f): f is string => typeof f === "string"),
    },
    cycle,
    price_cents: priceCents,
    currency_code: plan.currency_code,
    price_display: formatMoney(priceCents, plan.currency_code),
  }
}

export const APP_URL = (env.appUrl || "http://localhost:3000").replace(/\/$/, "")

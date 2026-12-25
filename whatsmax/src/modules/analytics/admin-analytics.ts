import { prisma } from "@/lib/db"
import { env } from "@/lib/env"

/**
 * Platform-wide analytics behind the admin dashboard.
 *
 * Port of the "Admin" section of Laravel's `AnalyticsService` plus the
 * `computeMrr` / `pctDelta` helpers of `Admin\DashboardController`. The payload
 * of `getAdminDashboard()` keeps Laravel's snake_case keys one to one.
 */

/* -------------------------------------------------------------------------
 * Types
 * ---------------------------------------------------------------------- */

export type AdminRange = 7 | 30 | 90

export type NameValue = { name: string; value: number }

/** One row of a daily series: `date` plus one integer per requested key. */
export type DateSeriesRow = { date: string } & Record<string, number | string>

export type MrrPoint = { month: string; mrr: number }
export type RevenueDay = { date: string; revenue: number }
export type ClientsDay = { date: string; clients: number }
export type ClientsWeek = { week: string; clients: number }
export type MessagesDay = DateSeriesRow
export type AiCostRow = { workspace_id: number; name: string; total_cost_cents: number }

export type RecentClient = {
  id: number
  name: string
  email: string | null
  status: string
  users_count: number
  created_at: string | null
}

export type RecentPayment = {
  id: number
  amount_cents: number
  currency: string
  status: string
  gateway: string
  user: string | null
  created_at: string | null
}

export type AdminDashboardStats = {
  mrr: number
  arpu: number
  subscriptions_active: number
  subscriptions_trialing: number
  clients_count: number
  new_clients: number
  new_clients_delta: number | null
  users_count: number
  new_users: number
  revenue_period_cents: number
  revenue_delta: number | null
  payments_this_month_cents: number
  messages_period: number
  messages_delta: number | null
  contacts_total: number
  conversations_total: number
}

export type AdminDashboardCharts = {
  mrr_trend: MrrPoint[]
  revenue_by_day: RevenueDay[]
  new_clients_by_day: ClientsDay[]
  new_clients: ClientsWeek[]
  plan_distribution: NameValue[]
  subscription_status: NameValue[]
  messages_by_day: MessagesDay[]
  channel_mix: NameValue[]
  top_ai_workspaces: AiCostRow[]
}

export type AdminDashboardData = {
  range: AdminRange
  stats: AdminDashboardStats
  charts: AdminDashboardCharts
  tables: { recent_clients: RecentClient[]; recent_payments: RecentPayment[] }
  warnings: string[]
}

/** The slice of a subscription + plan the MRR rule reads. */
export type MrrSubscription = {
  starts_at: Date | null
  renews_at: Date | null
  plan: {
    price_cents: number | null
    monthly_price_cents: number | null
    yearly_price_cents: number | null
  } | null
}

/* -------------------------------------------------------------------------
 * Pure helpers
 * ---------------------------------------------------------------------- */

const ACTIVE_STATUSES = ["active", "trialing"]

const round = (value: number, places: number): number => {
  const factor = 10 ** places
  return Math.round((value + Number.EPSILON) * factor) / factor
}

const pad2 = (n: number): string => String(n).padStart(2, "0")

/**
 * Local-calendar day key, same rule as the client dashboard: the ISO form is
 * UTC, so west of Greenwich an evening row would land in tomorrow's bucket.
 */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function startOfDay(date: Date): Date {
  const out = new Date(date)
  out.setHours(0, 0, 0, 0)
  return out
}

function endOfDay(date: Date): Date {
  const out = new Date(date)
  out.setHours(23, 59, 59, 999)
  return out
}

function addDays(date: Date, days: number): Date {
  const out = new Date(date)
  out.setDate(out.getDate() + days)
  return out
}

/**
 * Percentage change between two periods, one decimal. Null when there is no
 * comparable baseline — mirrors `DashboardController::pctDelta`.
 */
export function pctDelta(current: number, previous: number): number | null {
  if (previous <= 0) return current > 0 ? 100 : null
  return round(((current - previous) / previous) * 100, 1)
}

/** Whole calendar months from `from` to `to` (negative when `to` is earlier). */
export function wholeMonthsBetween(from: Date, to: Date): number {
  if (to.getTime() < from.getTime()) return -wholeMonthsBetween(to, from)
  let months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth())
  const anchor = new Date(from)
  anchor.setMonth(anchor.getMonth() + months)
  // `setMonth` overflows a short month (31 Jan + 1 → 3 Mar); both that and a
  // not-yet-reached day of month mean the last month is not complete.
  if (anchor.getTime() > to.getTime()) months -= 1
  return months
}

/**
 * Monthly-normalised price of one subscription, in cents.
 *
 * Mirrors the closure shared by `DashboardController::computeMrr` and
 * `AnalyticsService::mrrTrend`: the plan's monthly price (falling back to
 * `price_cents`), unless the term `renews_at − starts_at` spans 12 months or
 * more, in which case the yearly price divided by 12, truncated like PHP's
 * `(int)` cast.
 */
export function subscriptionMonthlyCents(sub: MrrSubscription): number {
  const plan = sub.plan
  if (!plan) return 0
  let cents = plan.monthly_price_cents ?? plan.price_cents ?? 0
  if (sub.renews_at && sub.starts_at && wholeMonthsBetween(sub.starts_at, sub.renews_at) >= 12) {
    cents = Math.trunc((plan.yearly_price_cents ?? plan.price_cents ?? 0) / 12)
  }
  return cents
}

/** Sum of the monthly-normalised prices, in currency units (not cents). */
export function sumMrr(subs: MrrSubscription[]): number {
  return subs.reduce((total, sub) => total + subscriptionMonthlyCents(sub) / 100, 0)
}

/**
 * Continuous day list between two dates (inclusive), zero-filling the days and
 * keys the query returned nothing for — mirrors `AnalyticsService::fillDateSeries`.
 */
export function fillDateSeries<K extends string>(
  from: Date,
  to: Date,
  byDate: Record<string, Partial<Record<K, number>> | undefined>,
  keys: readonly K[]
): Array<{ date: string } & Record<K, number>> {
  const result: Array<{ date: string } & Record<K, number>> = []
  const last = startOfDay(to).getTime()
  for (let day = startOfDay(from); day.getTime() <= last; day = addDays(day, 1)) {
    const date = dayKey(day)
    const item = { date } as { date: string } & Record<string, number>
    for (const key of keys) item[key] = Math.trunc(Number(byDate[date]?.[key] ?? 0)) || 0
    result.push(item as { date: string } & Record<K, number>)
  }
  return result
}

/** ISO-8601 week key (`YYYY-WW`, ISO week-numbering year) for a local date. */
export function isoWeekKey(date: Date): string {
  // Thursday of the same ISO week decides both the week-year and the number.
  const thursday = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7))
  const yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1)
  const week = Math.ceil(((thursday.getTime() - yearStart) / 86_400_000 + 1) / 7)
  return `${thursday.getUTCFullYear()}-${pad2(week)}`
}

const ucfirst = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1)

/* -------------------------------------------------------------------------
 * Raw-query plumbing
 * ---------------------------------------------------------------------- */

type Row = Record<string, unknown>

/** BigInt / Decimal / string aggregates from `$queryRaw` → plain number. */
const num = (value: unknown): number => {
  const n = Number(value ?? 0)
  return Number.isFinite(n) ? n : 0
}

/**
 * Prisma writes DATETIME columns in UTC, so a bare `DATE(created_at)` buckets by
 * the UTC calendar. Shifting by the server's current UTC offset first makes the
 * SQL buckets agree with `dayKey()`. (A DST change inside the window moves rows
 * written in the hour around midnight by one bucket — accepted.)
 */
const utcOffsetMinutes = (): number => -new Date().getTimezoneOffset()

/* -------------------------------------------------------------------------
 * Headline metrics
 * ---------------------------------------------------------------------- */

const MRR_PLAN_SELECT = {
  starts_at: true,
  renews_at: true,
  plan: { select: { price_cents: true, monthly_price_cents: true, yearly_price_cents: true } },
} as const

/**
 * Current platform MRR from active/trialing subscriptions, yearly normalised to
 * monthly — mirrors `DashboardController::computeMrr`. `plan_id` is a required
 * foreign key here, so Laravel's `whereHas('plan')` is implied.
 */
export async function computeMrr(): Promise<number> {
  const subs = await prisma.subscription.findMany({
    where: { status: { in: ACTIVE_STATUSES } },
    select: MRR_PLAN_SELECT,
  })
  return sumMrr(subs)
}

/** MRR per calendar month for the last N months — mirrors `mrrTrend`. */
export async function mrrTrend(months = 12): Promise<MrrPoint[]> {
  const now = new Date()
  const windowStart = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1)

  // One read for the whole window, then the per-month filter in memory: the
  // Laravel loop issues one query per month over the same rows.
  const subs = await prisma.subscription.findMany({
    where: {
      status: { in: ACTIVE_STATUSES },
      OR: [{ renews_at: null }, { renews_at: { gte: windowStart } }],
    },
    select: MRR_PLAN_SELECT,
  })

  const result: MrrPoint[] = []
  for (let i = months - 1; i >= 0; i--) {
    const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999)
    const live = subs.filter(
      (sub) =>
        sub.starts_at !== null &&
        sub.starts_at.getTime() <= monthEnd.getTime() &&
        (sub.renews_at === null || sub.renews_at.getTime() >= monthStart.getTime())
    )
    result.push({
      month: `${monthStart.getFullYear()}-${pad2(monthStart.getMonth() + 1)}`,
      mrr: round(sumMrr(live), 2),
    })
  }
  return result
}

/* -------------------------------------------------------------------------
 * Daily / weekly series
 * ---------------------------------------------------------------------- */

/** Daily succeeded revenue, in cents — mirrors `revenueByDay`. */
export async function revenueByDay(from: Date, to: Date): Promise<RevenueDay[]> {
  const offset = utcOffsetMinutes()
  const rows = (await prisma.$queryRaw`
    SELECT DATE_FORMAT(DATE_ADD(created_at, INTERVAL ${offset} MINUTE), '%Y-%m-%d') AS day,
           SUM(amount_cents) AS total
    FROM payment_transactions
    WHERE status = 'succeeded' AND created_at BETWEEN ${startOfDay(from)} AND ${endOfDay(to)}
    GROUP BY day ORDER BY day
  `) as Row[]

  const byDate: Record<string, { revenue: number }> = {}
  for (const r of rows) byDate[String(r.day)] = { revenue: num(r.total) }
  return fillDateSeries(from, to, byDate, ["revenue"] as const)
}

/** New client signups per day — mirrors `newClientsByDay`. */
export async function newClientsByDay(from: Date, to: Date): Promise<ClientsDay[]> {
  const offset = utcOffsetMinutes()
  const rows = (await prisma.$queryRaw`
    SELECT DATE_FORMAT(DATE_ADD(created_at, INTERVAL ${offset} MINUTE), '%Y-%m-%d') AS day,
           COUNT(*) AS total
    FROM clients
    WHERE created_at BETWEEN ${startOfDay(from)} AND ${endOfDay(to)}
    GROUP BY day ORDER BY day
  `) as Row[]

  const byDate: Record<string, { clients: number }> = {}
  for (const r of rows) byDate[String(r.day)] = { clients: num(r.total) }
  return fillDateSeries(from, to, byDate, ["clients"] as const)
}

/**
 * New client signups per ISO week for the last N weeks — mirrors
 * `newClientsPerWeek`. Laravel keys the SQL side with MySQL `%u` and the PHP
 * side with ISO `W`, which disagree around new year; both sides are ISO here.
 */
export async function newClientsPerWeek(weeks = 12): Promise<ClientsWeek[]> {
  const now = new Date()
  const rows = await prisma.client.findMany({
    where: { created_at: { gte: addDays(now, -weeks * 7) } },
    select: { created_at: true },
  })

  const counts = new Map<string, number>()
  for (const row of rows) {
    const key = isoWeekKey(row.created_at)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }

  const result: ClientsWeek[] = []
  for (let i = weeks - 1; i >= 0; i--) {
    const week = isoWeekKey(addDays(now, -i * 7))
    result.push({ week, clients: counts.get(week) ?? 0 })
  }
  return result
}

/** Platform-wide daily message counts per channel — mirrors `platformMessageVolumeByChannel`. */
export async function platformMessageVolumeByChannel(
  from: Date,
  to: Date
): Promise<MessagesDay[]> {
  const offset = utcOffsetMinutes()
  const rows = (await prisma.$queryRaw`
    SELECT DATE_FORMAT(DATE_ADD(created_at, INTERVAL ${offset} MINUTE), '%Y-%m-%d') AS day,
           channel, COUNT(*) AS total
    FROM messages
    WHERE created_at BETWEEN ${startOfDay(from)} AND ${endOfDay(to)}
    GROUP BY day, channel ORDER BY day
  `) as Row[]

  const byDate: Record<string, Record<string, number>> = {}
  const channels: string[] = []
  for (const r of rows) {
    const date = String(r.day)
    const channel = String(r.channel ?? "unknown")
    if (!channels.includes(channel)) channels.push(channel)
    byDate[date] = { ...byDate[date], [channel]: num(r.total) }
  }
  return fillDateSeries(from, to, byDate, channels)
}

/** Platform-wide channel mix over a range, largest first — mirrors `platformChannelMix`. */
export async function platformChannelMix(from: Date, to: Date): Promise<NameValue[]> {
  const rows = await prisma.message.groupBy({
    by: ["channel"],
    where: { created_at: { gte: startOfDay(from), lte: endOfDay(to) } },
    _count: { _all: true },
  })
  return rows
    .map((r) => ({ name: r.channel ?? "unknown", value: r._count._all }))
    .sort((a, b) => b.value - a.value)
}

/* -------------------------------------------------------------------------
 * Distributions
 * ---------------------------------------------------------------------- */

/** Active/trialing subscriptions per plan — mirrors `planDistribution`. */
export async function planDistribution(): Promise<NameValue[]> {
  const groups = await prisma.subscription.groupBy({
    by: ["plan_id"],
    where: { status: { in: ACTIVE_STATUSES } },
    _count: { _all: true },
  })
  if (groups.length === 0) return []

  const plans = await prisma.plan.findMany({
    where: { id: { in: groups.map((g) => g.plan_id) } },
    select: { id: true, name: true },
  })
  const names = new Map(plans.map((p) => [p.id, p.name]))
  return groups.map((g) => ({ name: names.get(g.plan_id) ?? "Unknown", value: g._count._all }))
}

/** Subscription count per status, largest first — mirrors `subscriptionStatusBreakdown`. */
export async function subscriptionStatusBreakdown(): Promise<NameValue[]> {
  const groups = await prisma.subscription.groupBy({ by: ["status"], _count: { _all: true } })
  return groups
    .map((g) => ({ name: ucfirst(g.status || "unknown"), value: g._count._all }))
    .sort((a, b) => b.value - a.value)
}

/** Top workspaces by summed AI run cost — mirrors `topWorkspacesByAiCost`. */
export async function topWorkspacesByAiCost(limit = 10): Promise<AiCostRow[]> {
  // `AiRun` carries no Prisma relation to `AiChatbot`, hence the raw join.
  const rows = (await prisma.$queryRaw`
    SELECT ai_chatbots.workspace_id AS workspace_id, workspaces.name AS name,
           SUM(ai_runs.cost_cents) AS total_cost_cents
    FROM ai_runs
    JOIN ai_chatbots ON ai_chatbots.id = ai_runs.chatbot_id
    JOIN workspaces ON workspaces.id = ai_chatbots.workspace_id
    GROUP BY ai_chatbots.workspace_id, workspaces.name
    ORDER BY total_cost_cents DESC
    LIMIT ${limit}
  `) as Row[]

  return rows.map((r) => ({
    workspace_id: num(r.workspace_id),
    name: String(r.name ?? ""),
    total_cost_cents: Math.trunc(num(r.total_cost_cents)),
  }))
}

/* -------------------------------------------------------------------------
 * Tables
 * ---------------------------------------------------------------------- */

/** Most recent client signups with their seat count — mirrors `recentClients`. */
export async function recentClients(limit = 6): Promise<RecentClient[]> {
  const clients = await prisma.client.findMany({
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: limit,
    select: { id: true, name: true, email: true, status: true, created_at: true },
  })
  if (clients.length === 0) return []

  // `Client` has no `users` relation in the Prisma schema — count by foreign key.
  const seats = await prisma.user.groupBy({
    by: ["client_id"],
    where: { client_id: { in: clients.map((c) => c.id) } },
    _count: { _all: true },
  })
  const seatCount = new Map(seats.map((s) => [s.client_id, s._count._all]))

  return clients.map((c) => ({
    id: c.id,
    name: c.name,
    email: c.email,
    status: c.status,
    users_count: seatCount.get(c.id) ?? 0,
    created_at: c.created_at?.toISOString() ?? null,
  }))
}

/** Most recent payment transactions — mirrors `recentPayments`. */
export async function recentPayments(limit = 6): Promise<RecentPayment[]> {
  const payments = await prisma.paymentTransaction.findMany({
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: limit,
    select: {
      id: true,
      amount_cents: true,
      currency_code: true,
      status: true,
      gateway: true,
      created_at: true,
      user: { select: { name: true, email: true } },
    },
  })

  return payments.map((p) => ({
    id: p.id,
    amount_cents: p.amount_cents,
    currency: p.currency_code ?? "USD",
    status: p.status,
    gateway: p.gateway,
    user: p.user?.name || p.user?.email || null,
    created_at: p.created_at?.toISOString() ?? null,
  }))
}

/* -------------------------------------------------------------------------
 * Warnings
 * ---------------------------------------------------------------------- */

export const MAIL_LOG_WARNING =
  'Mail transport is set to "log" – emails will NOT be delivered to users in production.'

/**
 * Laravel warns when `MAIL_MAILER=log` in production. Here an active row in
 * `smtp_configurations` overrides the env transport (see `src/lib/mailer.ts`),
 * so mail is only undeliverable when neither source provides SMTP.
 */
async function mailWarnings(): Promise<string[]> {
  const production = env.appEnv === "production" || process.env.NODE_ENV === "production"
  if (!production || env.mail.transport === "smtp") return []

  const active = await prisma.smtpConfiguration.findFirst({
    where: { is_active: true },
    orderBy: { id: "desc" },
    select: { host: true },
  })
  return active?.host ? [] : [MAIL_LOG_WARNING]
}

/* -------------------------------------------------------------------------
 * Dashboard payload
 * ---------------------------------------------------------------------- */

async function succeededCents(where: { gte: Date; lte?: Date }): Promise<number> {
  const sum = await prisma.paymentTransaction.aggregate({
    where: { status: "succeeded", created_at: where },
    _sum: { amount_cents: true },
  })
  return sum._sum.amount_cents ?? 0
}

/** Everything the admin dashboard renders — mirrors `Admin\DashboardController@__invoke`. */
export async function getAdminDashboard(range: AdminRange): Promise<AdminDashboardData> {
  const now = new Date()
  const from = startOfDay(addDays(now, -(range - 1)))
  const to = endOfDay(now)
  const prevTo = endOfDay(addDays(from, -1))
  const prevFrom = startOfDay(addDays(prevTo, -(range - 1)))
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

  const period = { gte: from, lte: to }
  const previous = { gte: prevFrom, lte: prevTo }

  const [
    mrr,
    subscriptionsActive,
    trialing,
    clientsCount,
    newClients,
    newClientsPrev,
    usersCount,
    newUsers,
    revenuePeriod,
    revenuePrev,
    paymentsThisMonth,
    messagesPeriod,
    messagesPrev,
    contactsTotal,
    conversationsTotal,
  ] = await Promise.all([
    computeMrr(),
    prisma.subscription.count({ where: { status: { in: ACTIVE_STATUSES } } }),
    prisma.subscription.count({ where: { status: "trialing" } }),
    prisma.client.count(),
    prisma.client.count({ where: { created_at: period } }),
    prisma.client.count({ where: { created_at: previous } }),
    prisma.user.count(),
    prisma.user.count({ where: { created_at: period } }),
    succeededCents(period),
    succeededCents(previous),
    succeededCents({ gte: startOfMonth }),
    prisma.message.count({ where: { created_at: period } }),
    prisma.message.count({ where: { created_at: previous } }),
    prisma.contact.count(),
    prisma.conversation.count(),
  ])

  const [
    mrrTrendSeries,
    revenueSeries,
    clientsSeries,
    clientsWeekly,
    plans,
    statuses,
    messagesSeries,
    channelMix,
    topAi,
    clientsTable,
    paymentsTable,
    warnings,
  ] = await Promise.all([
    mrrTrend(12),
    revenueByDay(from, to),
    newClientsByDay(from, to),
    newClientsPerWeek(12),
    planDistribution(),
    subscriptionStatusBreakdown(),
    platformMessageVolumeByChannel(from, to),
    platformChannelMix(from, to),
    topWorkspacesByAiCost(10),
    recentClients(6),
    recentPayments(6),
    mailWarnings(),
  ])

  return {
    range,
    stats: {
      mrr: round(mrr, 2),
      arpu: subscriptionsActive > 0 ? round(mrr / subscriptionsActive, 2) : 0,
      subscriptions_active: subscriptionsActive,
      subscriptions_trialing: trialing,
      clients_count: clientsCount,
      new_clients: newClients,
      new_clients_delta: pctDelta(newClients, newClientsPrev),
      users_count: usersCount,
      new_users: newUsers,
      revenue_period_cents: revenuePeriod,
      revenue_delta: pctDelta(revenuePeriod, revenuePrev),
      payments_this_month_cents: paymentsThisMonth,
      messages_period: messagesPeriod,
      messages_delta: pctDelta(messagesPeriod, messagesPrev),
      contacts_total: contactsTotal,
      conversations_total: conversationsTotal,
    },
    charts: {
      mrr_trend: mrrTrendSeries,
      revenue_by_day: revenueSeries,
      new_clients_by_day: clientsSeries,
      new_clients: clientsWeekly,
      plan_distribution: plans,
      subscription_status: statuses,
      messages_by_day: messagesSeries,
      channel_mix: channelMix,
      top_ai_workspaces: topAi,
    },
    tables: { recent_clients: clientsTable, recent_payments: paymentsTable },
    warnings,
  }
}

import Link from "next/link"
import { AlertTriangle } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { StatCard } from "@/components/dashboard/stat-card"
import { ColumnChart, type ColumnDatum } from "@/components/charts/column-chart"
import type { SparkPoint } from "@/components/charts/sparkline"
import { BarChart } from "@/components/reports/bar-chart"
import type { AdminDashboardData, NameValue } from "@/modules/analytics/admin-analytics"
import { LineChart, type LinePoint } from "@/components/admin/dashboard/line-chart"
import { getT } from "@/lib/t"
import {
  channelLabel,
  fromCents,
  parseDayKey,
  shortDate,
  usd,
  usdExact,
} from "@/components/admin/dashboard/format"

/**
 * Body of the admin dashboard — port of Laravel's `Pages/Admin/Dashboard.jsx`.
 * A server component: only the charts underneath are interactive.
 */

/* -------------------------------------------------------------------------
 * Series shaping
 * ---------------------------------------------------------------------- */

function dayLabels(key: string): { label: string; title: string } {
  const date = parseDayKey(key)
  return {
    label: date.toLocaleDateString(undefined, { day: "numeric", month: "short" }),
    title: date.toLocaleDateString(undefined, {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    }),
  }
}

function monthLabels(key: string): { label: string; title: string } {
  const [year, month] = key.split("-").map(Number)
  const date = new Date(year, (month || 1) - 1, 1)
  return {
    // January carries the year so a 12-month window shows where it turns over.
    label:
      date.getMonth() === 0
        ? date.toLocaleDateString(undefined, { month: "short", year: "2-digit" })
        : date.toLocaleDateString(undefined, { month: "short" }),
    title: date.toLocaleDateString(undefined, { month: "long", year: "numeric" }),
  }
}

/** Sum of every channel in one `messages_by_day` row. */
function rowTotal(row: Record<string, number | string>): number {
  let total = 0
  for (const [key, value] of Object.entries(row)) {
    if (key !== "date") total += Number(value || 0)
  }
  return total
}

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  active: "default",
  succeeded: "default",
  trialing: "secondary",
  pending: "secondary",
  failed: "destructive",
  inactive: "outline",
  refunded: "outline",
}

function StatusBadge({ status, fallback }: { status: string; fallback: string }) {
  return (
    <Badge variant={STATUS_VARIANT[status] ?? "outline"} className="capitalize">
      {status || fallback}
    </Badge>
  )
}

/** Laravel draws these three as donuts; here they are share bars with value + percentage. */
function ShareBars({ data, emptyLabel }: { data: NameValue[]; emptyLabel: string }) {
  // Merge rows that share a display name: the bars are keyed by label.
  const merged = new Map<string, number>()
  for (const d of data) merged.set(d.name, (merged.get(d.name) ?? 0) + d.value)
  const sorted = [...merged].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  const total = sorted.reduce((sum, d) => sum + d.value, 0)
  return (
    <BarChart
      data={sorted.map((d) => ({ label: d.name, value: d.value }))}
      barClassName="bg-viz-1"
      emptyLabel={emptyLabel}
      formatValue={(value) =>
        `${value.toLocaleString()} · ${total > 0 ? Math.round((value / total) * 100) : 0}%`
      }
    />
  )
}

/** Amber banners for platform misconfiguration; rendered above the page header, as in Laravel. */
export function AdminWarnings({ warnings }: { warnings: string[] }) {
  if (warnings.length === 0) return null
  return (
    <div className="space-y-2" role="alert">
      {warnings.map((warning) => (
        <div
          key={warning}
          className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{warning}</span>
        </div>
      ))}
    </div>
  )
}

const QUICK_LINKS = [
  { href: "/admin/clients", labelKey: "admin.client_management" },
  { href: "/admin/subscriptions", labelKey: "admin.nav.subscriptions" },
  { href: "/admin/plans", labelKey: "admin.plans" },
  { href: "/admin/payments", labelKey: "admin.payments" },
  { href: "/admin/coupons", labelKey: "admin.nav.coupons" },
  { href: "/admin/ai", labelKey: "admin.nav.ai" },
  { href: "/admin/queue", labelKey: "admin.nav.queue" },
  { href: "/admin/settings", labelKey: "admin.nav.settings" },
]

const TH = "text-muted-foreground pb-2 text-left text-xs font-medium"

/* -------------------------------------------------------------------------
 * Component
 * ---------------------------------------------------------------------- */

export async function AdminDashboard({ data }: { data: AdminDashboardData }) {
  const { t } = await getT()
  const { range, stats: s, charts, tables } = data
  const comparison = t("admin.vs_previous_days", { n: range })
  const lastDays = t("admin.last_n_days", { n: range })

  // ── Sparklines ──────────────────────────────────────────────────────────
  const mrrSpark: SparkPoint[] = charts.mrr_trend.map((d) => ({
    label: monthLabels(d.month).title,
    value: d.mrr,
  }))
  const revenueSpark: SparkPoint[] = charts.revenue_by_day.map((d) => ({
    label: dayLabels(d.date).title,
    value: d.revenue,
  }))
  const clientsSpark: SparkPoint[] = charts.new_clients_by_day.map((d) => ({
    label: dayLabels(d.date).title,
    value: d.clients,
  }))
  const messagesSpark: SparkPoint[] = charts.messages_by_day.map((d) => ({
    label: dayLabels(String(d.date)).title,
    value: rowTotal(d),
  }))

  // ── Chart series ────────────────────────────────────────────────────────
  const mrrPoints: LinePoint[] = charts.mrr_trend.map((d) => ({
    ...monthLabels(d.month),
    value: d.mrr,
    display: usdExact(d.mrr),
  }))

  // Currency units, not cents: an axis reading "250,000" for $2,500 misleads.
  const revenueData: ColumnDatum[] = charts.revenue_by_day.map((d) => ({
    ...dayLabels(d.date),
    values: [d.revenue / 100],
  }))

  const clientsData: ColumnDatum[] = charts.new_clients_by_day.map((d) => ({
    ...dayLabels(d.date),
    values: [d.clients],
  }))

  // Two series at most (the palette has no third hue that clears the CVD
  // floor): the period's leading channel against everything else folded. The
  // full per-channel split is the channel-mix card below.
  const channelMix = [...charts.channel_mix].sort((a, b) => b.value - a.value)
  const topChannel = channelMix[0]?.name ?? null
  const hasOtherChannels = channelMix.length > 1
  const messagesData: ColumnDatum[] = charts.messages_by_day.map((d) => {
    const top = topChannel ? Number(d[topChannel] || 0) : 0
    return {
      ...dayLabels(String(d.date)),
      values: hasOtherChannels ? [top, rowTotal(d) - top] : [top],
    }
  })
  const messagesSeries = [
    { key: "top", label: topChannel ? channelLabel(topChannel) : t("admin.messages_period"), color: "var(--viz-1)" },
    ...(hasOtherChannels
      ? [{ key: "other", label: t("admin.other_channels"), color: "var(--viz-2)" }]
      : []),
  ]

  return (
    <div className="space-y-6">
      {/* KPI tiles */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard title={t("admin.mrr")} value={usd(s.mrr)} hint={`${t("admin.arpu")} ${usd(s.arpu)}`} trend={mrrSpark} />
        <StatCard
          title={t("admin.revenue_period")}
          value={fromCents(s.revenue_period_cents)}
          delta={{ percent: s.revenue_delta, label: comparison }}
          trend={revenueSpark}
        />
        <StatCard title={t("admin.payments_this_month")} value={fromCents(s.payments_this_month_cents)} />
        <StatCard
          title={t("admin.active_subscriptions")}
          value={s.subscriptions_active.toLocaleString()}
          hint={t("admin.trialing_count", { count: s.subscriptions_trialing.toLocaleString() })}
        />
        <StatCard title={t("admin.clients_count")} value={s.clients_count.toLocaleString()} />
        <StatCard
          title={t("admin.new_clients_by_day")}
          value={s.new_clients.toLocaleString()}
          delta={{ percent: s.new_clients_delta, label: comparison }}
          trend={clientsSpark}
        />
        <StatCard
          title={t("admin.users_count")}
          value={s.users_count.toLocaleString()}
          hint={`+${s.new_users.toLocaleString()} ${t("admin.this_period")}`}
        />
        <StatCard
          title={t("admin.messages_period")}
          value={s.messages_period.toLocaleString()}
          delta={{ percent: s.messages_delta, label: comparison }}
          trend={messagesSpark}
        />
        <StatCard title={t("admin.contacts_total")} value={s.contacts_total.toLocaleString()} />
        <StatCard title={t("admin.conversations_total")} value={s.conversations_total.toLocaleString()} />
      </div>

      {/* Revenue + growth trends */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("admin.mrr_trend")}</CardTitle>
          </CardHeader>
          <CardContent>
            <LineChart
              data={mrrPoints}
              seriesLabel={t("admin.mrr")}
              xLabel={t("admin.col_month")}
              valuePrefix="$"
              emptyLabel={t("admin.no_mrr_data")}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("admin.revenue_by_day")}</CardTitle>
            <CardDescription>{lastDays}</CardDescription>
          </CardHeader>
          <CardContent>
            <ColumnChart
              data={revenueData}
              series={[{ key: "revenue", label: t("admin.revenue_dollars_label"), color: "var(--viz-1)" }]}
              height={200}
              emptyLabel={t("admin.no_payments_period")}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("admin.new_clients_by_day")}</CardTitle>
            <CardDescription>{lastDays}</CardDescription>
          </CardHeader>
          <CardContent>
            <ColumnChart
              data={clientsData}
              series={[{ key: "clients", label: t("admin.new_clients_label"), color: "var(--viz-1)" }]}
              height={200}
              emptyLabel={t("admin.no_new_clients_period")}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("admin.platform_messages")}</CardTitle>
            <CardDescription>{lastDays}</CardDescription>
          </CardHeader>
          <CardContent>
            <ColumnChart
              data={messagesData}
              series={messagesSeries}
              height={200}
              emptyLabel={t("admin.no_message_data")}
            />
          </CardContent>
        </Card>
      </div>

      {/* Distributions */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("admin.plan_distribution")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ShareBars data={charts.plan_distribution} emptyLabel={t("admin.no_subscription_data")} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("admin.subscription_status")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ShareBars data={charts.subscription_status} emptyLabel={t("admin.no_subscription_data")} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("admin.channel_mix")}</CardTitle>
            <CardDescription>{lastDays}</CardDescription>
          </CardHeader>
          <CardContent>
            <ShareBars
              data={charts.channel_mix.map((d) => ({ name: channelLabel(d.name), value: d.value }))}
              emptyLabel={t("admin.no_message_data")}
            />
          </CardContent>
        </Card>
      </div>

      {/* Recent activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("admin.recent_clients")}</CardTitle>
            <CardAction>
              <Link href="/admin/clients" className="text-brand text-sm hover:underline">
                {t("admin.view_all")}
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th scope="col" className={TH}>{t("common.name")}</th>
                    <th scope="col" className={TH}>{t("admin.col_users")}</th>
                    <th scope="col" className={TH}>{t("admin.col_status")}</th>
                    <th scope="col" className={`${TH} text-right`}>{t("admin.col_created")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {tables.recent_clients.map((c) => (
                    <tr key={c.id}>
                      <td className="max-w-48 py-2 pr-3">
                        <p className="truncate font-medium">{c.name}</p>
                        <p className="text-muted-foreground truncate text-xs">{c.email ?? "—"}</p>
                      </td>
                      <td className="text-muted-foreground py-2 pr-3 tabular-nums">
                        {c.users_count.toLocaleString()}
                      </td>
                      <td className="py-2 pr-3">
                        <StatusBadge status={c.status} fallback={t("admin.status_unknown")} />
                      </td>
                      <td className="text-muted-foreground py-2 text-right whitespace-nowrap">
                        {shortDate(c.created_at)}
                      </td>
                    </tr>
                  ))}
                  {tables.recent_clients.length === 0 && (
                    <tr>
                      <td colSpan={4} className="text-muted-foreground py-6 text-center">
                        {t("admin.no_clients")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("admin.recent_payments")}</CardTitle>
            <CardAction>
              <Link href="/admin/payments" className="text-brand text-sm hover:underline">
                {t("admin.view_all")}
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th scope="col" className={TH}>{t("admin.col_user")}</th>
                    <th scope="col" className={TH}>{t("admin.col_gateway")}</th>
                    <th scope="col" className={TH}>{t("admin.col_status")}</th>
                    <th scope="col" className={`${TH} text-right`}>{t("admin.amount")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {tables.recent_payments.map((p) => (
                    <tr key={p.id}>
                      <td className="max-w-48 truncate py-2 pr-3">{p.user || "—"}</td>
                      <td className="text-muted-foreground py-2 pr-3 capitalize">
                        {p.gateway || "—"}
                      </td>
                      <td className="py-2 pr-3">
                        <StatusBadge status={p.status} fallback={t("admin.status_unknown")} />
                      </td>
                      <td className="py-2 text-right font-medium tabular-nums">
                        {fromCents(p.amount_cents)}
                      </td>
                    </tr>
                  ))}
                  {tables.recent_payments.length === 0 && (
                    <tr>
                      <td colSpan={4} className="text-muted-foreground py-6 text-center">
                        {t("admin.no_payments")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Top AI workspaces */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("admin.top_workspaces_ai_cost")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th scope="col" className={TH}>{t("admin.workspace")}</th>
                  <th scope="col" className={`${TH} text-right`}>{t("admin.ai_cost")}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {charts.top_ai_workspaces.map((row) => (
                  <tr key={row.workspace_id}>
                    <td className="py-2 pr-3">{row.name}</td>
                    <td className="text-muted-foreground py-2 text-right tabular-nums">
                      {fromCents(row.total_cost_cents)}
                    </td>
                  </tr>
                ))}
                {charts.top_ai_workspaces.length === 0 && (
                  <tr>
                    <td colSpan={2} className="text-muted-foreground py-4 text-center">
                      {t("admin.no_ai_usage")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Quick links */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("admin.quick_links")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {QUICK_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="bg-muted text-foreground hover:bg-accent hover:text-accent-foreground rounded-md px-3 py-1.5 text-sm transition-colors"
              >
                {t(link.labelKey)}
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

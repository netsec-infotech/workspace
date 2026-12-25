import { Share2 } from "lucide-react"
import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { getWorkspaceId } from "@/lib/tenancy"
import * as analytics from "@/modules/analytics/client-analytics"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { StatCard } from "@/components/dashboard/stat-card"
import { EmptyState } from "@/components/empty-state"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { BarChart } from "@/components/reports/bar-chart"
import { StatusBadge } from "@/components/reports/status-badge"
import { humanize } from "@/components/charts/series"
import { DateRangeFilter } from "@/components/reports/date-range-filter"
import { describeRange, reportRange, type ReportSearchParams } from "@/components/reports/report-range"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("reports.social_title") }
}

/**
 * Port of Client\Reports\SocialReportController + Pages/client/Reports/Social/Index.jsx:
 * from/to range, posts by network, status breakdown, 20 most recent posts
 * (the recent list is deliberately not range-scoped, as in Laravel).
 */
export default async function SocialReportPage({
  searchParams,
}: {
  searchParams: Promise<ReportSearchParams>
}) {
  await requireUserPage()
  const { t } = await getT()
  const workspaceId = await getWorkspaceId()
  const { range, dateRange } = reportRange(await searchParams)

  if (!workspaceId) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("reports.social_title")} description={t("reports.social_subtitle")} />
        <PageOverview feature="reports-social" />
        <EmptyState icon={Share2} title={t("reports.no_workspace_selected")} />
      </div>
    )
  }

  const [byNetwork, byStatus, recentPosts] = await Promise.all([
    analytics.socialPostsByNetwork(workspaceId, range),
    analytics.socialPostsByStatus(workspaceId, range),
    analytics.recentSocialPosts(workspaceId, 20),
  ])

  const total = byStatus.reduce((s, g) => s + g.value, 0)
  const count = (status: string) => byStatus.find((g) => g.name === status)?.value ?? 0

  const statusOrder = ["draft", "scheduled", "publishing", "published", "failed"]
  const statusBars = statusOrder
    .map((status) => ({ label: t(`reports.status_${status}`), value: count(status) }))
    .filter((b) => b.value > 0)
  const networkBars = byNetwork.map((n) => ({ label: humanize(n.name), value: n.value }))

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("reports.social_title")}
        description={`${t("reports.social_subtitle")} · ${describeRange(range)}`}
      />

      <PageOverview feature="reports-social" />

      <DateRangeFilter from={dateRange.from} to={dateRange.to} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title={t("reports.kpi_posts_created")} value={total.toLocaleString()} />
        <StatCard title={t("reports.kpi_published")} value={count("published").toLocaleString()} />
        <StatCard title={t("reports.kpi_scheduled")} value={count("scheduled").toLocaleString()} />
        <StatCard
          title={t("reports.kpi_failed")}
          value={count("failed").toLocaleString()}
          hint={t("reports.hint_networks_targeted", { count: networkBars.length })}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("reports.posts_by_network")}</CardTitle>
          </CardHeader>
          <CardContent>
            <BarChart
              data={networkBars}
              barClassName="bg-viz-1"
              emptyLabel={t("reports.no_posts_network")}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("reports.status_breakdown")}</CardTitle>
          </CardHeader>
          <CardContent>
            <BarChart data={statusBars} barClassName="bg-viz-1" emptyLabel={t("reports.no_posts")} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("reports.recent_posts")}</CardTitle>
        </CardHeader>
        <CardContent>
          {recentPosts.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("reports.no_posts_found")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("reports.col_title")}</TableHead>
                  <TableHead>{t("reports.col_networks")}</TableHead>
                  <TableHead>{t("reports.col_status")}</TableHead>
                  <TableHead className="text-right">{t("reports.col_scheduled")}</TableHead>
                  <TableHead className="text-right">{t("reports.col_published")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentPosts.map((p) => {
                  const title = p.title || p.body?.slice(0, 60) || t("reports.post_no_title")
                  const networks = [...new Set(p.accountTargets.map((t) => t.socialAccount.network as string))]
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="max-w-xs truncate font-medium">
                        {p.post_url ? (
                          <a href={p.post_url} target="_blank" rel="noreferrer" className="hover:underline">
                            {title}
                          </a>
                        ) : (
                          title
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs capitalize">
                        {networks.length ? networks.join(", ") : "—"}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={p.status} />
                      </TableCell>
                      <TableCell className="text-muted-foreground text-right text-xs">
                        {p.scheduled_at ? p.scheduled_at.toLocaleString() : "—"}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-right text-xs">
                        {p.published_at ? p.published_at.toLocaleString() : "—"}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

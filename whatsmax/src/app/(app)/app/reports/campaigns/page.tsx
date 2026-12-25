import Link from "next/link"
import { Radio, Users, CheckCircle, Send } from "lucide-react"
import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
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

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("reports.campaigns_title") }
}

const CAMPAIGN_STATUSES = [
  "draft",
  "queued",
  "sending",
  "paused",
  "completed",
  "failed",
] as const

export default async function CampaignsReportPage() {
  await requireUserPage()
  const { t } = await getT()
  const workspaceId = await getWorkspaceId()

  if (!workspaceId) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("reports.campaigns_title")} description={t("reports.campaigns_subtitle")} />

        <PageOverview feature="reports-campaigns" />
        <EmptyState icon={Radio} title={t("reports.no_workspace_selected")} />
      </div>
    )
  }

  const [statusGroups, recipientGroups, totalCampaigns, recentCampaigns] = await Promise.all([
    prisma.campaign.groupBy({
      by: ["status"],
      where: { workspace_id: workspaceId },
      _count: { _all: true },
    }),
    prisma.campaignRecipient.groupBy({
      by: ["status"],
      where: { campaign: { workspace_id: workspaceId } },
      _count: { _all: true },
    }),
    prisma.campaign.count({ where: { workspace_id: workspaceId } }),
    prisma.campaign.findMany({
      where: { workspace_id: workspaceId },
      orderBy: { created_at: "desc" },
      take: 10,
      select: {
        uuid: true,
        name: true,
        status: true,
        channel: true,
        recipients: { select: { status: true } },
      },
    }),
  ])

  const recipientCounts = new Map(recipientGroups.map((g) => [g.status, g._count._all]))
  const totalRecipients = recipientGroups.reduce((s, g) => s + g._count._all, 0)
  // Mirror Laravel: sent = sent|delivered|read; delivered = delivered|read
  const sent =
    (recipientCounts.get("sent") ?? 0) +
    (recipientCounts.get("delivered") ?? 0) +
    (recipientCounts.get("read") ?? 0)
  const delivered = (recipientCounts.get("delivered") ?? 0) + (recipientCounts.get("read") ?? 0)
  const failed = recipientCounts.get("failed") ?? 0
  const deliveryRate = totalRecipients > 0 ? Math.round((delivered / totalRecipients) * 1000) / 10 : 0

  const statusBars = CAMPAIGN_STATUSES.map((status) => ({
    label: t(`reports.status_${status}`),
    value: statusGroups.find((g) => g.status === status)?._count._all ?? 0,
  })).filter((b) => b.value > 0)

  const tableRows = recentCampaigns.map((c) => {
    const counts = { sent: 0, delivered: 0, failed: 0, queued: 0, read: 0 } as Record<string, number>
    for (const r of c.recipients) counts[r.status] = (counts[r.status] ?? 0) + 1
    const total = c.recipients.length
    const rowDelivered = counts.delivered + counts.read
    return {
      uuid: c.uuid,
      name: c.name,
      status: c.status,
      channel: c.channel,
      total,
      sent: counts.sent + counts.delivered + counts.read,
      delivered: rowDelivered,
      failed: counts.failed,
      deliveredPct: total > 0 ? Math.round((rowDelivered / total) * 100) : 0,
    }
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("reports.campaigns_title")}
        description={t("reports.campaigns_subtitle")}
      />

      <PageOverview feature="reports-campaigns" />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title={t("client.kpi_campaigns")} value={totalCampaigns} icon={Radio} />
        <StatCard title={t("reports.recipients")} value={totalRecipients.toLocaleString()} icon={Users} />
        <StatCard
          title={t("reports.kpi_sent")}
          value={sent.toLocaleString()}
          icon={Send}
          hint={t("reports.hint_failed", { count: failed.toLocaleString() })}
        />
        <StatCard
          title={t("reports.kpi_delivery_rate")}
          value={`${deliveryRate}%`}
          icon={CheckCircle}
          hint={t("reports.hint_delivered", { count: delivered.toLocaleString() })}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("reports.campaigns_by_status")}</CardTitle>
        </CardHeader>
        <CardContent>
          <BarChart data={statusBars} emptyLabel={t("client.no_campaigns")} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("client.recent_campaigns")}</CardTitle>
        </CardHeader>
        <CardContent>
          {tableRows.length === 0 ? (
            <EmptyState icon={Radio} title={t("client.no_campaigns")} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("campaign.col_campaign")}</TableHead>
                  <TableHead>{t("reports.col_status")}</TableHead>
                  <TableHead className="text-right">{t("reports.recipients")}</TableHead>
                  <TableHead className="text-right">{t("reports.kpi_sent")}</TableHead>
                  <TableHead className="text-right">{t("reports.kpi_failed")}</TableHead>
                  <TableHead className="w-40">{t("reports.kpi_delivered")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tableRows.map((r) => (
                  <TableRow key={r.uuid}>
                    <TableCell className="font-medium">
                      <Link href={`/app/reports/campaigns/${r.uuid}`} className="hover:underline">
                        {r.name}
                      </Link>
                      <span className="text-muted-foreground ml-2 text-xs">{r.channel}</span>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={r.status} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{r.total}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.sent}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.failed}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="bg-muted h-2 flex-1 overflow-hidden rounded-full">
                          <div
                            className="h-full rounded-full bg-green-500"
                            style={{ width: `${r.deliveredPct}%` }}
                          />
                        </div>
                        <span className="text-muted-foreground w-10 text-right text-xs tabular-nums">
                          {r.deliveredPct}%
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

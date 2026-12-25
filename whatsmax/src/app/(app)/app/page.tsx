import Link from "next/link"
import { Inbox, Megaphone, Repeat, Users } from "lucide-react"
import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { getAppName } from "@/lib/branding"
import { effectiveSubscription } from "@/modules/billing/service"
import * as analytics from "@/modules/analytics/client-analytics"
import { pctDelta, presetRange, previousRange } from "@/modules/analytics/client-range"
import { StatCard } from "@/components/dashboard/stat-card"
import { PageHeader } from "@/components/page-header"
import { EmptyState } from "@/components/empty-state"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ColumnChart } from "@/components/charts/column-chart"
import { FunnelBars } from "@/components/charts/funnel-bars"
import { columnsFromSeries, humanize, sparkFromSeries } from "@/components/charts/series"
import { BarChart } from "@/components/reports/bar-chart"
import { RangeFilter } from "@/components/dashboard/range-filter"
import { OnboardingNudge } from "@/components/dashboard/onboarding-nudge"
import { ProductTour } from "@/components/dashboard/product-tour"
import { PlanPanel, QuickLinks, UsagePanels, type CurrentPlan } from "@/components/dashboard/account-panels"
import { parseRange, type RangeDays } from "@/components/dashboard/range"
import {
  AgentLeaderboard,
  RecentCampaigns,
  RecentConversations,
  UpcomingSchedule,
  WorkspaceSnapshot,
  type RecentConversation,
  type ScheduledItem,
} from "@/components/dashboard/activity-panels"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("client.dashboard") }
}

/**
 * Client dashboard — port of Client\DashboardController + Pages/client/Dashboard.jsx.
 *
 * Every Laravel widget is here (sent/received/conversation/contact KPIs with
 * previous-period deltas, campaigns + AI runs/cost, the AI-token, opened-vs-
 * resolved, contacts-growth, automation-run and social-post charts, agent
 * leaderboard, recent conversations/campaigns, plan + renewal, team seats,
 * workspaces, quick links, onboarding nudge, first-run tour). The layout is the
 * port's own: all-time totals sit above the range control, everything the
 * `?range=` filter scopes sits below it, and account widgets close the page.
 * Port-only additions kept from the redesign: avg first response, conversations
 * by status, campaign delivery funnel, scheduled-next.
 */

function formatDuration(seconds: number | null): string {
  if (seconds === null) return "—"
  if (seconds < 60) return `${Math.round(seconds)}s`
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`
  return `${(seconds / 3600).toFixed(1)}h`
}

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`

/** `first_run` in DashboardController: account created in the last five minutes. */
function isFirstRun(createdAt: Date): boolean {
  return Date.now() - createdAt.getTime() < 5 * 60_000
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>
}) {
  const { t } = await getT()
  const user = await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const days: RangeDays = parseRange((await searchParams).range)
  const firstName = user.name.split(" ")[0]

  // ── Account-level state (not workspace- or range-scoped) ─────────────────
  const [effective, teamMembers, workspacesCount, appName] = await Promise.all([
    effectiveSubscription(user),
    user.client_id ? prisma.user.count({ where: { client_id: user.client_id } }) : Promise.resolve(1),
    // User::accessibleWorkspaces(): owned ∪ member.
    prisma.workspace.count({
      where: { OR: [{ owner_id: user.id }, { members: { some: { user_id: user.id } } }] },
    }),
    getAppName(),
  ])

  const currentPlan: CurrentPlan | null = effective
    ? {
        name: effective.plan.name,
        // effectiveSubscription() only returns live subscriptions — `isActive()` in Laravel.
        status: "active",
        renewsAt:
          effective.kind === "client" ? effective.subscription.ends_at : effective.subscription.renews_at,
        managedByAdmin: effective.kind === "client",
      }
    : null

  const limits = effective?.plan.limits
  const rawSeatLimit =
    limits && typeof limits === "object" && !Array.isArray(limits)
      ? (limits as Record<string, unknown>).users
      : null
  const seatLimit = rawSeatLimit == null || Number.isNaN(Number(rawSeatLimit)) ? null : Number(rawSeatLimit)

  const onboarding = await analytics.onboardingProgress(user, workspaceId, effective !== null)
  const isClientAdministrator = user.client_role === "administrator"
  const firstRun = isFirstRun(user.created_at)

  const nudge =
    onboarding.next_step && onboarding.percent < 100 ? (
      <OnboardingNudge
        label={t(`onboarding.step_${onboarding.next_step.key}`, {
          defaultValue: onboarding.next_step.label,
        })}
        href={onboarding.next_step.href}
        percent={onboarding.percent}
        done={onboarding.done}
        total={onboarding.total}
      />
    ) : null

  const account = (
    <section aria-label={t("dashboard.account")} className="space-y-4 border-t pt-6">
      <h2 className="text-base font-semibold">{t("dashboard.account")}</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <PlanPanel plan={currentPlan} />
        <UsagePanels teamMembers={teamMembers} teamLimit={seatLimit} workspaces={workspacesCount} />
      </div>
      <QuickLinks isClientAdministrator={isClientAdministrator} />
    </section>
  )

  if (!workspaceId) {
    return (
      <div className="space-y-6">
        <ProductTour show={firstRun} appName={appName} />
        <PageHeader title={t("dashboard.greeting", { name: firstName })} />
        {nudge}
        <EmptyState
          icon={Inbox}
          title={t("client.no_workspace_title")}
          description={t("client.no_workspace_body")}
          action={
            <Link href="/app/workspaces" className="text-brand text-sm font-medium hover:underline">
              {t("client.manage_workspaces")}
            </Link>
          }
        />
        {account}
      </div>
    )
  }

  // ── Windows: current + the equally long one before it (for deltas) ───────
  const range = presetRange(days)
  const previous = previousRange(range)
  const now = new Date()
  const workspace = { workspace_id: workspaceId }
  const inRange = { gte: range.from, lte: range.to }
  const inPrevious = { gte: previous.from, lte: previous.to }
  const campaignScope = { campaign: workspace, created_at: inRange }

  const [
    totalContacts,
    openConversations,
    totalCampaigns,
    activeAutomations,
    messagesOut,
    messagesOutPrev,
    messagesIn,
    messagesInPrev,
    contactsNew,
    contactsNewPrev,
    conversationsNew,
    conversationsNewPrev,
    aiKpis,
    response,
    responsePrev,
    volume,
    aiTokens,
    conversationSeries,
    contactsGrowth,
    channelMix,
    statusMix,
    automationRuns,
    socialPosts,
    leaderboard,
    recentConversationRows,
    recentCampaignRows,
    recipientsSent,
    recipientsDelivered,
    recipientsRead,
    recipientsClicked,
    upcomingCampaigns,
    upcomingPosts,
  ] = await Promise.all([
    prisma.contact.count({ where: { ...workspace, deleted_at: null } }),
    prisma.conversation.count({ where: { ...workspace, status: { in: ["open", "pending"] } } }),
    prisma.campaign.count({ where: workspace }),
    prisma.automation.count({ where: { ...workspace, status: "active" } }),

    analytics.messageCount(workspaceId, range, "out"),
    analytics.messageCount(workspaceId, previous, "out"),
    analytics.messageCount(workspaceId, range, "in"),
    analytics.messageCount(workspaceId, previous, "in"),
    prisma.contact.count({ where: { ...workspace, deleted_at: null, created_at: inRange } }),
    prisma.contact.count({ where: { ...workspace, deleted_at: null, created_at: inPrevious } }),
    prisma.conversation.count({ where: { ...workspace, created_at: inRange } }),
    prisma.conversation.count({ where: { ...workspace, created_at: inPrevious } }),
    analytics.aiKpis(workspaceId, range),
    analytics.averageFirstResponseSeconds(workspaceId, range),
    analytics.averageFirstResponseSeconds(workspaceId, previous),

    analytics.messageVolumeByDirection(workspaceId, range),
    analytics.aiUsageByDay(workspaceId, range),
    analytics.conversationsResolvedOverTime(workspaceId, range),
    analytics.contactsGrowthByDay(workspaceId, range),
    analytics.conversationChannelMix(workspaceId, range),
    analytics.conversationsByStatus(workspaceId, range),
    analytics.automationRunsByStatus(workspaceId, range),
    analytics.socialPostsByStatus(workspaceId, range),

    analytics.agentLeaderboard(workspaceId, range),
    analytics.recentConversations(workspaceId, 6),
    analytics.recentCampaigns(workspaceId, 6),

    prisma.campaignRecipient.count({ where: { ...campaignScope, sent_at: { not: null } } }),
    prisma.campaignRecipient.count({ where: { ...campaignScope, delivered_at: { not: null } } }),
    prisma.campaignRecipient.count({ where: { ...campaignScope, read_at: { not: null } } }),
    prisma.campaignRecipient.count({ where: { ...campaignScope, clicked_at: { not: null } } }),

    prisma.campaign.findMany({
      where: { ...workspace, schedule_at: { gte: now } },
      orderBy: { schedule_at: "asc" },
      take: 5,
      select: { uuid: true, name: true, status: true, schedule_at: true },
    }),
    prisma.socialMediaPost.findMany({
      where: { ...workspace, scheduled_at: { gte: now }, status: { in: ["draft", "scheduled"] } },
      orderBy: { scheduled_at: "asc" },
      take: 5,
      select: { id: true, title: true, body: true, status: true, scheduled_at: true },
    }),
  ])

  // The header line is the one number an agent acts on first, not a greeting.
  const headline =
    openConversations === 0
      ? t("dashboard.no_open_conversations")
      : t(
          openConversations === 1
            ? "dashboard.open_conversation_waiting"
            : "dashboard.open_conversations_waiting",
          { count: openConversations.toLocaleString() }
        )

  const comparison = t("dashboard.vs_previous_days", { days })
  const noBaseline = t("dashboard.nothing_to_compare")

  // ── Automation runs: completed vs everything else (two hues only) ────────
  const automationColumns = automationRuns.series.map((row) => {
    const completed = Number(row.completed ?? 0)
    const total = automationRuns.statuses.reduce((sum, status) => sum + Number(row[status] ?? 0), 0)
    return { date: row.date, completed, other: total - completed }
  })
  const automationBreakdown = automationRuns.totals
    .map((t) => `${t.value.toLocaleString()} ${t.name}`)
    .join(" · ")

  const funnelStages = [
    { label: t("reports.series_sent"), value: recipientsSent },
    { label: t("reports.series_delivered"), value: recipientsDelivered },
    { label: t("reports.series_read"), value: recipientsRead },
    { label: t("reports.kpi_clicked"), value: recipientsClicked },
  ]

  const bars = (rows: { name: string; value: number }[]) =>
    rows
      .filter((r) => r.value > 0)
      .map((r) => ({ label: humanize(r.name, t("dashboard.unknown")), value: r.value }))

  const recent: RecentConversation[] = recentConversationRows.map((c) => ({
    uuid: c.uuid,
    name: c.contact,
    channel: c.channel,
    status: c.status,
    preview: c.preview,
    at: c.last_message_at,
    unread: c.unread,
  }))

  const scheduled: ScheduledItem[] = [
    ...upcomingCampaigns
      .filter((campaign) => campaign.schedule_at !== null)
      .map((campaign) => ({
        key: `campaign-${campaign.uuid}`,
        kind: "campaign" as const,
        title: campaign.name,
        href: `/app/campaigns/${campaign.uuid}`,
        status: campaign.status,
        at: campaign.schedule_at!,
      })),
    ...upcomingPosts
      .filter((post) => post.scheduled_at !== null)
      .map((post) => ({
        key: `post-${post.id}`,
        kind: "post" as const,
        title: post.title || post.body?.slice(0, 60) || t("dashboard.untitled_post"),
        href: `/app/social/posts/${post.id}/edit`,
        status: post.status,
        at: post.scheduled_at!,
      })),
  ]
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, 5)

  return (
    <div className="space-y-6">
      <ProductTour show={firstRun} appName={appName} />
      <PageHeader title={t("dashboard.greeting", { name: firstName })} description={headline} />

      {nudge}

      {/* All-time totals, deliberately above the range control — they are the
       * one band on this page the filter does not scope. */}
      <WorkspaceSnapshot
        items={[
          { label: t("client.kpi_contacts"), value: totalContacts, href: "/app/contacts", icon: Users },
          {
            label: t("client.kpi_open_conversations"),
            value: openConversations,
            href: "/app/inbox",
            icon: Inbox,
          },
          { label: t("client.kpi_campaigns"), value: totalCampaigns, href: "/app/campaigns", icon: Megaphone },
          {
            label: t("client.kpi_automations"),
            value: activeAutomations,
            href: "/app/automations",
            icon: Repeat,
          },
        ]}
      />

      {/* One filter row. Everything below re-reads the same window. */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-t pt-6">
        <div>
          <h2 className="text-base font-semibold">{t("dashboard.activity")}</h2>
          <p className="text-muted-foreground text-sm">
            {t("dashboard.range_description", {
              from: range.from.toLocaleDateString(undefined, { day: "numeric", month: "long" }),
              days,
            })}
          </p>
        </div>
        <RangeFilter value={days} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          title={t("client.kpi_messages_sent")}
          value={messagesOut.toLocaleString()}
          delta={{ percent: pctDelta(messagesOut, messagesOutPrev), label: comparison, emptyLabel: noBaseline }}
          trend={sparkFromSeries(volume, ["out"])}
        />
        <StatCard
          title={t("client.kpi_messages_received")}
          value={messagesIn.toLocaleString()}
          delta={{ percent: pctDelta(messagesIn, messagesInPrev), label: comparison, emptyLabel: noBaseline }}
          trend={sparkFromSeries(volume, ["in"])}
        />
        <StatCard
          title={t("client.kpi_new_conversations")}
          value={conversationsNew.toLocaleString()}
          delta={{
            percent: pctDelta(conversationsNew, conversationsNewPrev),
            label: comparison,
            emptyLabel: noBaseline,
          }}
          trend={sparkFromSeries(conversationSeries, ["opened"])}
        />
        <StatCard
          title={t("client.chart_contacts_growth")}
          value={contactsNew.toLocaleString()}
          delta={{ percent: pctDelta(contactsNew, contactsNewPrev), label: comparison, emptyLabel: noBaseline }}
          trend={sparkFromSeries(contactsGrowth, ["contacts"])}
        />
        <StatCard
          title={t("client.kpi_ai_runs")}
          value={aiKpis.total_runs.toLocaleString()}
          hint={t("dashboard.ai_runs_hint", {
            cost: money(aiKpis.total_cost_cents),
            tokens: aiKpis.total_tokens.toLocaleString(),
          })}
          trend={sparkFromSeries(aiTokens, ["runs"])}
        />
        <StatCard
          title={t("dashboard.avg_first_response")}
          value={formatDuration(response.seconds)}
          hint={t("dashboard.measured_count", { count: response.measured.toLocaleString() })}
          // No delta at all when either window is unmeasured — "—" with a
          // percentage under it would imply a number we do not have.
          delta={
            response.seconds !== null && responsePrev.seconds !== null
              ? {
                  percent: pctDelta(response.seconds, responsePrev.seconds),
                  label: comparison,
                  emptyLabel: noBaseline,
                  lowerIsBetter: true,
                }
              : undefined
          }
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("dashboard.message_volume")}</CardTitle>
          <CardAction>
            <Link href="/app/reports/inbox" className="text-brand text-sm hover:underline">
              {t("dashboard.inbox_report")}
            </Link>
          </CardAction>
        </CardHeader>
        <CardContent>
          <ColumnChart
            data={columnsFromSeries(volume, ["in", "out"])}
            series={[
              { key: "in", label: t("dashboard.inbound"), color: "var(--viz-1)" },
              { key: "out", label: t("dashboard.outbound"), color: "var(--viz-2)" },
            ]}
            emptyLabel={t("dashboard.no_messages_period")}
          />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("dashboard.conversations_opened_vs_resolved")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ColumnChart
              layout="grouped"
              data={columnsFromSeries(conversationSeries, ["opened", "resolved"])}
              series={[
                { key: "opened", label: t("client.chart_opened"), color: "var(--viz-1)" },
                { key: "resolved", label: t("client.chart_resolved"), color: "var(--viz-2)" },
              ]}
              emptyLabel={t("dashboard.no_conversations_period")}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("client.chart_ai_tokens")}</CardTitle>
            <CardAction>
              <Link href="/app/reports/ai" className="text-brand text-sm hover:underline">
                {t("dashboard.ai_report")}
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            <ColumnChart
              data={columnsFromSeries(aiTokens, ["prompt", "completion"])}
              series={[
                { key: "prompt", label: t("client.chart_prompt"), color: "var(--viz-1)" },
                { key: "completion", label: t("client.chart_completion"), color: "var(--viz-2)" },
              ]}
              emptyLabel={t("dashboard.no_ai_usage_period")}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("dashboard.contacts_growth")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ColumnChart
              data={columnsFromSeries(contactsGrowth, ["contacts"])}
              series={[{ key: "contacts", label: t("client.chart_contacts_growth"), color: "var(--viz-1)" }]}
              emptyLabel={t("dashboard.no_new_contacts_period")}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("client.chart_automation_runs")}</CardTitle>
            <CardAction>
              <Link href="/app/reports/automations" className="text-brand text-sm hover:underline">
                {t("dashboard.automations_report")}
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-3">
            <ColumnChart
              data={columnsFromSeries(automationColumns, ["completed", "other"])}
              series={[
                { key: "completed", label: t("reports.col_completed"), color: "var(--viz-1)" },
                { key: "other", label: t("dashboard.automation_other_statuses"), color: "var(--viz-2)" },
              ]}
              emptyLabel={t("dashboard.no_automation_runs_period")}
            />
            {automationBreakdown && (
              <p className="text-muted-foreground text-xs">{automationBreakdown}</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("dashboard.conversations_by_status")}</CardTitle>
          </CardHeader>
          <CardContent>
            <BarChart
              data={bars(statusMix)}
              barClassName="bg-viz-1"
              emptyLabel={t("dashboard.no_conversations_started_period")}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("client.chart_channel_mix")}</CardTitle>
          </CardHeader>
          <CardContent>
            <BarChart
              data={bars(channelMix)}
              barClassName="bg-viz-1"
              formatValue={(value) => t("dashboard.conversations_short", { count: value.toLocaleString() })}
              emptyLabel={t("dashboard.no_messages_period")}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("client.chart_social_posts")}</CardTitle>
            <CardAction>
              <Link href="/app/reports/social" className="text-brand text-sm hover:underline">
                {t("dashboard.social_report")}
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            <BarChart
              data={bars(socialPosts)}
              barClassName="bg-viz-1"
              emptyLabel={t("dashboard.no_social_posts_period")}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("dashboard.campaign_delivery")}</CardTitle>
            <CardAction>
              <Link href="/app/reports/campaigns" className="text-brand text-sm hover:underline">
                {t("dashboard.campaign_report")}
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            <FunnelBars stages={funnelStages} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("client.agent_leaderboard")}</CardTitle>
            <CardAction>
              <Link href="/app/reports/inbox" className="text-brand text-sm hover:underline">
                {t("dashboard.inbox_report")}
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            <AgentLeaderboard agents={leaderboard} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("client.recent_conversations")}</CardTitle>
          <CardAction>
            <Link href="/app/inbox" className="text-brand text-sm hover:underline">
              {t("dashboard.open_inbox")}
            </Link>
          </CardAction>
        </CardHeader>
        <CardContent>
          <RecentConversations items={recent} />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("client.recent_campaigns")}</CardTitle>
            <CardAction>
              <Link href="/app/campaigns" className="text-brand text-sm hover:underline">
                {t("client.view_all")}
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            <RecentCampaigns items={recentCampaignRows} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("dashboard.scheduled_next")}</CardTitle>
            <CardAction>
              <Link href="/app/social/calendar" className="text-brand text-sm hover:underline">
                {t("nav.calendar")}
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            <UpcomingSchedule items={scheduled} />
          </CardContent>
        </Card>
      </div>

      {account}
    </div>
  )
}

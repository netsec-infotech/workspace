import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import {
  fillDateSeries,
  slaSeries,
  sqlTzOffset,
  type DateRange,
  type SlaPoint,
} from "./client-range"

/**
 * Client-side analytics — port of the workspace-scoped half of
 * App\Services\AnalyticsService (the admin half lives in admin-analytics.ts).
 * Feeds the client dashboard, the five /app/reports pages and the per-campaign
 * report.
 *
 * Raw SQL (MySQL) because the queries aggregate with DATE()/JOIN across
 * relations, which Prisma's groupBy cannot express. EVERY query is scoped by
 * `workspace_id` (directly or through the owning chatbot / automation /
 * conversation join) — callers pass the id from `getWorkspaceId()`.
 *
 * Day buckets: Prisma stores DATETIME as UTC, so `DATE(col)` would bucket by
 * UTC day while the range bounds are server-local days (Carbon startOfDay in
 * the app timezone). Each query therefore shifts the column with CONVERT_TZ to
 * the server's offset before formatting, so SQL buckets and `fillDateSeries`
 * keys name the same calendar days.
 */

type Row = Record<string, unknown>
const num = (v: unknown): number => (v == null ? 0 : Number(v))
const str = (v: unknown): string => (v == null ? "" : String(v))

/** `DATE_FORMAT(CONVERT_TZ(<col>, '+00:00', <offset>), '%Y-%m-%d')` */
function localDay(column: string, range: DateRange): Prisma.Sql {
  return Prisma.sql`DATE_FORMAT(CONVERT_TZ(${Prisma.raw(column)}, '+00:00', ${sqlTzOffset(range.to)}), '%Y-%m-%d')`
}

function localHour(column: string): Prisma.Sql {
  return Prisma.sql`DATE_FORMAT(CONVERT_TZ(${Prisma.raw(column)}, '+00:00', ${sqlTzOffset()}), '%Y-%m-%d %H:00')`
}

// ── Messages ────────────────────────────────────────────────────────────────

/** Daily message counts per channel — AnalyticsService::messageVolumeByChannel. */
export async function messageVolumeByChannel(wsId: number, range: DateRange) {
  const day = localDay("messages.created_at", range)
  const rows = (await prisma.$queryRaw`
    SELECT ${day} AS date, messages.channel AS channel, COUNT(*) AS total
    FROM messages
    JOIN conversations ON conversations.id = messages.conversation_id
    WHERE conversations.workspace_id = ${wsId}
      AND messages.created_at BETWEEN ${range.from} AND ${range.to}
    GROUP BY date, messages.channel
    ORDER BY date
  `) as Row[]

  const byDate: Record<string, Record<string, number>> = {}
  const channels = new Set<string>()
  for (const r of rows) {
    const channel = str(r.channel)
    channels.add(channel)
    ;(byDate[str(r.date)] ??= {})[channel] = num(r.total)
  }
  return { channels: [...channels], series: fillDateSeries(range, byDate, [...channels]) }
}

/** Daily inbound/outbound counts — the dashboard's message-volume chart. */
export async function messageVolumeByDirection(wsId: number, range: DateRange) {
  const day = localDay("messages.created_at", range)
  const rows = (await prisma.$queryRaw`
    SELECT ${day} AS date, messages.direction AS direction, COUNT(*) AS total
    FROM messages
    JOIN conversations ON conversations.id = messages.conversation_id
    WHERE conversations.workspace_id = ${wsId}
      AND messages.created_at BETWEEN ${range.from} AND ${range.to}
    GROUP BY date, messages.direction
    ORDER BY date
  `) as Row[]

  const byDate: Record<string, Partial<Record<"in" | "out", number>>> = {}
  for (const r of rows) {
    const direction = str(r.direction) === "in" ? "in" : "out"
    const bucket = (byDate[str(r.date)] ??= {})
    bucket[direction] = (bucket[direction] ?? 0) + num(r.total)
  }
  return fillDateSeries(range, byDate, ["in", "out"] as const)
}

/** Message count in a window by direction — DashboardController::messageCount. */
export async function messageCount(
  wsId: number,
  range: DateRange,
  direction?: "in" | "out"
): Promise<number> {
  return prisma.message.count({
    where: {
      conversation: { workspace_id: wsId },
      created_at: { gte: range.from, lte: range.to },
      ...(direction ? { direction } : {}),
    },
  })
}

// ── Campaigns ───────────────────────────────────────────────────────────────

/**
 * Headline numbers for one campaign — the `$kpis` block of
 * CampaignReportController. Status buckets are cumulative (a `read` recipient
 * also counts as sent and delivered), clicked/opted-out come from timestamps.
 */
export async function campaignKpis(campaignId: number) {
  const rows = (await prisma.$queryRaw`
    SELECT COUNT(*) AS total,
           SUM(CASE WHEN status IN ('sent', 'delivered', 'read') THEN 1 ELSE 0 END) AS sent,
           SUM(CASE WHEN status IN ('delivered', 'read') THEN 1 ELSE 0 END) AS delivered,
           SUM(CASE WHEN status = 'read' THEN 1 ELSE 0 END) AS read_count,
           SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
           SUM(CASE WHEN clicked_at IS NOT NULL THEN 1 ELSE 0 END) AS clicked,
           SUM(CASE WHEN opted_out_at IS NOT NULL THEN 1 ELSE 0 END) AS opted_out
    FROM campaign_recipients
    WHERE campaign_id = ${campaignId}
  `) as Row[]
  const r = rows[0] ?? {}
  const total = num(r.total)
  const pct = (n: number) => (total > 0 ? Math.round((n / total) * 1000) / 10 : 0)
  const delivered = num(r.delivered)
  const read = num(r.read_count)
  const failed = num(r.failed)
  const clicked = num(r.clicked)
  const optedOut = num(r.opted_out)
  return {
    total,
    sent: num(r.sent),
    delivered,
    read,
    failed,
    clicked,
    opted_out: optedOut,
    delivered_pct: pct(delivered),
    read_pct: pct(read),
    failed_pct: pct(failed),
    clicked_pct: pct(clicked),
    opted_out_pct: pct(optedOut),
  }
}

/** Status bucket counts, empty steps dropped — AnalyticsService::campaignFunnel. */
export async function campaignFunnel(campaignId: number) {
  const rows = (await prisma.$queryRaw`
    SELECT status, COUNT(*) AS total FROM campaign_recipients
    WHERE campaign_id = ${campaignId} GROUP BY status
  `) as Row[]
  const counts: Record<string, number> = {}
  for (const r of rows) counts[str(r.status)] = num(r.total)
  return ["queued", "sent", "delivered", "read", "failed"]
    .map((s) => ({ name: s.charAt(0).toUpperCase() + s.slice(1), value: counts[s] ?? 0 }))
    .filter((i) => i.value > 0)
}

/** Hourly sent/delivered/read counts — AnalyticsService::campaignDeliveryOverTime. */
export async function campaignDeliveryOverTime(campaignId: number) {
  const q = async (column: "sent_at" | "delivered_at" | "read_at") => {
    const hour = localHour(column)
    const rows = (await prisma.$queryRaw`
      SELECT ${hour} AS hour, COUNT(*) AS total
      FROM campaign_recipients
      WHERE campaign_id = ${campaignId} AND ${Prisma.raw(column)} IS NOT NULL
      GROUP BY hour ORDER BY hour
    `) as Row[]
    const map: Record<string, number> = {}
    for (const r of rows) map[str(r.hour)] = num(r.total)
    return map
  }
  const [sent, delivered, read] = await Promise.all([q("sent_at"), q("delivered_at"), q("read_at")])
  const hours = [
    ...new Set([...Object.keys(sent), ...Object.keys(delivered), ...Object.keys(read)]),
  ].sort()
  return hours.map((hour) => ({
    hour,
    sent: sent[hour] ?? 0,
    delivered: delivered[hour] ?? 0,
    read: read[hour] ?? 0,
  }))
}

/** Average seconds between status transitions — AnalyticsService::campaignDeliveryLag. */
export async function campaignDeliveryLag(campaignId: number) {
  const rows = (await prisma.$queryRaw`
    SELECT
      AVG(CASE WHEN sent_at IS NOT NULL AND delivered_at IS NOT NULL
          THEN TIMESTAMPDIFF(SECOND, sent_at, delivered_at) END) AS sent_to_delivered,
      AVG(CASE WHEN delivered_at IS NOT NULL AND read_at IS NOT NULL
          THEN TIMESTAMPDIFF(SECOND, delivered_at, read_at) END) AS delivered_to_read,
      AVG(CASE WHEN sent_at IS NOT NULL AND read_at IS NOT NULL
          THEN TIMESTAMPDIFF(SECOND, sent_at, read_at) END) AS sent_to_read
    FROM campaign_recipients
    WHERE campaign_id = ${campaignId}
  `) as Row[]
  const r = rows[0] ?? {}
  return {
    sent_to_delivered: Math.round(num(r.sent_to_delivered)),
    delivered_to_read: Math.round(num(r.delivered_to_read)),
    sent_to_read: Math.round(num(r.sent_to_read)),
  }
}

/** Failed-reason breakdown — AnalyticsService::campaignFailedReasons. */
export async function campaignFailedReasons(campaignId: number) {
  const rows = (await prisma.$queryRaw`
    SELECT COALESCE(failed_reason, 'unknown') AS name, COUNT(*) AS value
    FROM campaign_recipients
    WHERE campaign_id = ${campaignId} AND status = 'failed'
    GROUP BY name ORDER BY value DESC
  `) as Row[]
  return rows.map((r) => ({ name: str(r.name), value: num(r.value) }))
}

/** Latest campaigns with recipient counts — AnalyticsService::recentCampaigns. */
export async function recentCampaigns(wsId: number, limit = 6) {
  const rows = await prisma.campaign.findMany({
    where: { workspace_id: wsId },
    orderBy: { created_at: "desc" },
    take: limit,
    select: {
      id: true,
      uuid: true,
      name: true,
      channel: true,
      status: true,
      created_at: true,
      _count: { select: { recipients: true } },
    },
  })
  return rows.map((c) => ({
    id: c.id,
    uuid: c.uuid,
    name: c.name,
    channel: c.channel as string,
    status: c.status as string,
    recipients: c._count.recipients,
    created_at: c.created_at,
  }))
}

// ── AI usage ────────────────────────────────────────────────────────────────

/**
 * AI run KPIs — AnalyticsService::aiKpis. Laravel's error rate counts
 * `status = "failed"`, a value the ai_runs enum (ok / error / guardrail_trip)
 * never holds, so it always reads 0%; the port counts `error`, which is what
 * the KPI is labelled as.
 */
export async function aiKpis(wsId: number, range: DateRange) {
  const rows = (await prisma.$queryRaw`
    SELECT COUNT(*) AS total_runs,
           SUM(prompt_tokens) AS prompt_tokens,
           SUM(completion_tokens) AS completion_tokens,
           SUM(cost_cents) AS total_cost_cents,
           AVG(latency_ms) AS avg_latency_ms,
           SUM(CASE WHEN ai_runs.status = 'error' THEN 1 ELSE 0 END) AS failed_runs
    FROM ai_runs
    JOIN ai_chatbots ON ai_chatbots.id = ai_runs.chatbot_id
    WHERE ai_chatbots.workspace_id = ${wsId}
      AND ai_runs.created_at BETWEEN ${range.from} AND ${range.to}
  `) as Row[]
  const r = rows[0] ?? {}
  const totalRuns = num(r.total_runs)
  const failed = num(r.failed_runs)
  const prompt = num(r.prompt_tokens)
  const completion = num(r.completion_tokens)
  return {
    total_runs: totalRuns,
    total_tokens: prompt + completion,
    prompt_tokens: prompt,
    completion_tokens: completion,
    total_cost_cents: num(r.total_cost_cents),
    avg_latency_ms: Math.round(num(r.avg_latency_ms)),
    failed_runs: failed,
    error_rate: totalRuns > 0 ? Math.round((failed / totalRuns) * 1000) / 10 : 0,
  }
}

/** Daily prompt/completion tokens + cost — AnalyticsService::aiUsageByDay. */
export async function aiUsageByDay(wsId: number, range: DateRange) {
  const day = localDay("ai_runs.created_at", range)
  const rows = (await prisma.$queryRaw`
    SELECT ${day} AS date,
           SUM(prompt_tokens) AS prompt,
           SUM(completion_tokens) AS completion,
           SUM(cost_cents) AS cost_cents,
           COUNT(*) AS runs
    FROM ai_runs
    JOIN ai_chatbots ON ai_chatbots.id = ai_runs.chatbot_id
    WHERE ai_chatbots.workspace_id = ${wsId}
      AND ai_runs.created_at BETWEEN ${range.from} AND ${range.to}
    GROUP BY date ORDER BY date
  `) as Row[]
  const byDate: Record<string, Record<string, number>> = {}
  for (const r of rows) {
    byDate[str(r.date)] = {
      prompt: num(r.prompt),
      completion: num(r.completion),
      cost_cents: num(r.cost_cents),
      runs: num(r.runs),
    }
  }
  return fillDateSeries(range, byDate, ["prompt", "completion", "cost_cents", "runs"] as const)
}

/** Tokens + cost per model — AnalyticsService::aiUsageByModel. */
export async function aiUsageByModel(wsId: number, range: DateRange) {
  const rows = (await prisma.$queryRaw`
    SELECT ai_runs.model AS model,
           SUM(prompt_tokens + completion_tokens) AS tokens,
           SUM(cost_cents) AS cost_cents
    FROM ai_runs
    JOIN ai_chatbots ON ai_chatbots.id = ai_runs.chatbot_id
    WHERE ai_chatbots.workspace_id = ${wsId}
      AND ai_runs.created_at BETWEEN ${range.from} AND ${range.to}
    GROUP BY ai_runs.model ORDER BY tokens DESC
  `) as Row[]
  return rows.map((r) => ({
    name: r.model ? str(r.model) : "unknown",
    value: num(r.tokens),
    cost_cents: num(r.cost_cents),
  }))
}

/** Top chatbots by runs — AnalyticsService::topChatbots. */
export async function topChatbots(wsId: number, range: DateRange, limit = 10) {
  const rows = (await prisma.$queryRaw`
    SELECT ai_runs.chatbot_id AS chatbot_id,
           ai_chatbots.name AS name,
           COUNT(*) AS runs,
           SUM(prompt_tokens + completion_tokens) AS tokens,
           AVG(latency_ms) AS avg_latency_ms
    FROM ai_runs
    JOIN ai_chatbots ON ai_chatbots.id = ai_runs.chatbot_id
    WHERE ai_chatbots.workspace_id = ${wsId}
      AND ai_runs.created_at BETWEEN ${range.from} AND ${range.to}
    GROUP BY ai_runs.chatbot_id, ai_chatbots.name
    ORDER BY runs DESC
    LIMIT ${limit}
  `) as Row[]
  return rows.map((r) => ({
    chatbot_id: num(r.chatbot_id),
    name: str(r.name),
    runs: num(r.runs),
    tokens: num(r.tokens),
    avg_latency_ms: Math.round(num(r.avg_latency_ms)),
  }))
}

// ── Inbox / conversations ───────────────────────────────────────────────────

/** Daily opened vs resolved — AnalyticsService::conversationsResolvedOverTime. */
export async function conversationsResolvedOverTime(wsId: number, range: DateRange) {
  const openedDay = localDay("created_at", range)
  const resolvedDay = localDay("updated_at", range)
  const [opened, resolved] = (await Promise.all([
    prisma.$queryRaw`
      SELECT ${openedDay} AS date, COUNT(*) AS total FROM conversations
      WHERE workspace_id = ${wsId} AND created_at BETWEEN ${range.from} AND ${range.to}
      GROUP BY date ORDER BY date
    `,
    prisma.$queryRaw`
      SELECT ${resolvedDay} AS date, COUNT(*) AS total FROM conversations
      WHERE workspace_id = ${wsId} AND status = 'resolved'
        AND updated_at BETWEEN ${range.from} AND ${range.to}
      GROUP BY date ORDER BY date
    `,
  ])) as [Row[], Row[]]

  const byDate: Record<string, Partial<Record<"opened" | "resolved", number>>> = {}
  for (const r of opened) (byDate[str(r.date)] ??= {}).opened = num(r.total)
  for (const r of resolved) (byDate[str(r.date)] ??= {}).resolved = num(r.total)
  return fillDateSeries(range, byDate, ["opened", "resolved"] as const)
}

/** Distinct conversations per message channel — AnalyticsService::conversationChannelMix. */
export async function conversationChannelMix(wsId: number, range: DateRange) {
  const rows = (await prisma.$queryRaw`
    SELECT messages.channel AS name, COUNT(DISTINCT conversations.id) AS value
    FROM messages
    JOIN conversations ON conversations.id = messages.conversation_id
    WHERE conversations.workspace_id = ${wsId}
      AND messages.created_at BETWEEN ${range.from} AND ${range.to}
    GROUP BY messages.channel ORDER BY value DESC
  `) as Row[]
  return rows.map((r) => ({ name: str(r.name), value: num(r.value) }))
}

/** Conversations opened in the window, by current status. */
export async function conversationsByStatus(wsId: number, range: DateRange) {
  const groups = await prisma.conversation.groupBy({
    by: ["status"],
    where: { workspace_id: wsId, created_at: { gte: range.from, lte: range.to } },
    _count: { _all: true },
  })
  return groups
    .map((g) => ({ name: g.status as string, value: g._count._all }))
    .sort((a, b) => b.value - a.value)
}

export type AgentLeaderboardRow = {
  user_id: number
  name: string
  handled: number
  avg_first_response_min: number | null
}

/**
 * Conversations handled + average first-response minutes per assigned agent —
 * AnalyticsService::agentLeaderboard (first inbound message → first outbound
 * `sent_at`, per conversation).
 */
export async function agentLeaderboard(wsId: number, range: DateRange): Promise<AgentLeaderboardRow[]> {
  const handled = await prisma.conversation.groupBy({
    by: ["assigned_user_id"],
    where: {
      workspace_id: wsId,
      assigned_user_id: { not: null },
      created_at: { gte: range.from, lte: range.to },
    },
    _count: { _all: true },
  })
  if (handled.length === 0) return []

  const userIds = handled.map((h) => h.assigned_user_id as number)

  const [responseRows, users] = await Promise.all([
    prisma.$queryRaw`
      SELECT c.assigned_user_id AS assigned_user_id,
             AVG(TIMESTAMPDIFF(MINUTE, first_in.created_at, first_out.sent_at)) AS avg_first_response_min
      FROM conversations c
      JOIN (
        SELECT m.conversation_id, MIN(m.created_at) AS created_at
        FROM messages m
        JOIN conversations mc ON mc.id = m.conversation_id
        WHERE m.direction = 'in' AND mc.workspace_id = ${wsId}
        GROUP BY m.conversation_id
      ) first_in ON first_in.conversation_id = c.id
      JOIN (
        SELECT m.conversation_id, MIN(m.sent_at) AS sent_at
        FROM messages m
        JOIN conversations mc ON mc.id = m.conversation_id
        WHERE m.direction = 'out' AND mc.workspace_id = ${wsId}
        GROUP BY m.conversation_id
      ) first_out ON first_out.conversation_id = c.id
      WHERE c.workspace_id = ${wsId}
        AND c.assigned_user_id IN (${Prisma.join(userIds)})
        AND c.created_at BETWEEN ${range.from} AND ${range.to}
      GROUP BY c.assigned_user_id
    ` as Promise<Row[]>,
    prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } }),
  ])

  const response = new Map<number, number | null>()
  for (const r of responseRows) {
    response.set(
      num(r.assigned_user_id),
      r.avg_first_response_min == null ? null : Math.round(num(r.avg_first_response_min))
    )
  }
  const names = new Map(users.map((u) => [u.id, u.name]))

  return handled
    .map((h) => {
      const id = h.assigned_user_id as number
      return {
        user_id: id,
        name: names.get(id) ?? "Unknown",
        handled: h._count._all,
        avg_first_response_min: response.get(id) ?? null,
      }
    })
    .sort((a, b) => b.handled - a.handled)
}

async function slaMetrics(
  wsId: number,
  range: DateRange,
  endField: "first_response_at" | "resolved_at"
): Promise<SlaPoint[]> {
  const day = localDay(endField, range)
  const rows = (await prisma.$queryRaw`
    SELECT ${day} AS date,
           TIMESTAMPDIFF(SECOND, created_at, ${Prisma.raw(endField)}) AS seconds
    FROM conversations
    WHERE workspace_id = ${wsId}
      AND ${Prisma.raw(endField)} IS NOT NULL
      AND ${Prisma.raw(endField)} BETWEEN ${range.from} AND ${range.to}
  `) as Row[]
  return slaSeries(
    range,
    rows.map((r) => ({ date: str(r.date), seconds: num(r.seconds) }))
  )
}

/** Median + P95 first-response seconds per day — AnalyticsService::firstResponseTimes. */
export function firstResponseTimes(wsId: number, range: DateRange) {
  return slaMetrics(wsId, range, "first_response_at")
}

/** Median + P95 resolution seconds per day — AnalyticsService::resolutionTimes. */
export function resolutionTimes(wsId: number, range: DateRange) {
  return slaMetrics(wsId, range, "resolved_at")
}

/** Average first-response seconds for conversations opened in the window. */
export async function averageFirstResponseSeconds(
  wsId: number,
  range: DateRange
): Promise<{ seconds: number | null; measured: number }> {
  const rows = (await prisma.$queryRaw`
    SELECT AVG(TIMESTAMPDIFF(SECOND, created_at, first_response_at)) AS seconds, COUNT(*) AS measured
    FROM conversations
    WHERE workspace_id = ${wsId}
      AND first_response_at IS NOT NULL
      AND first_response_at >= created_at
      AND created_at BETWEEN ${range.from} AND ${range.to}
  `) as Row[]
  const r = rows[0] ?? {}
  const measured = num(r.measured)
  return { seconds: measured > 0 ? num(r.seconds) : null, measured }
}

/** Most recently active conversations — AnalyticsService::recentConversations. */
export async function recentConversations(wsId: number, limit = 6) {
  const rows = await prisma.conversation.findMany({
    where: { workspace_id: wsId },
    orderBy: { last_message_at: "desc" },
    take: limit,
    select: {
      id: true,
      uuid: true,
      status: true,
      unread_count: true,
      last_message_at: true,
      contact: { select: { first_name: true, last_name: true, phone_e164: true, email: true } },
      channelAccount: { select: { channel: true } },
      messages: { orderBy: { created_at: "desc" }, take: 1, select: { body: true } },
    },
  })
  return rows.map((c) => {
    const name = [c.contact?.first_name, c.contact?.last_name].filter(Boolean).join(" ").trim()
    return {
      id: c.id,
      uuid: c.uuid,
      contact: name || c.contact?.phone_e164 || c.contact?.email || "Unknown",
      channel: (c.channelAccount?.channel as string | undefined) ?? null,
      status: c.status as string,
      unread: c.unread_count,
      preview: c.messages[0]?.body ?? null,
      last_message_at: c.last_message_at,
    }
  })
}

// ── Contacts ────────────────────────────────────────────────────────────────

/** New contacts per day — AnalyticsService::contactsGrowthByDay. */
export async function contactsGrowthByDay(wsId: number, range: DateRange) {
  const day = localDay("created_at", range)
  const rows = (await prisma.$queryRaw`
    SELECT ${day} AS date, COUNT(*) AS total FROM contacts
    WHERE workspace_id = ${wsId} AND deleted_at IS NULL
      AND created_at BETWEEN ${range.from} AND ${range.to}
    GROUP BY date ORDER BY date
  `) as Row[]
  const byDate: Record<string, Partial<Record<"contacts", number>>> = {}
  for (const r of rows) byDate[str(r.date)] = { contacts: num(r.total) }
  return fillDateSeries(range, byDate, ["contacts"] as const)
}

// ── Automations ─────────────────────────────────────────────────────────────

/** Daily runs per status — AnalyticsService::automationRunsByStatus. */
export async function automationRunsByStatus(wsId: number, range: DateRange) {
  const day = localDay("automation_runs.created_at", range)
  const rows = (await prisma.$queryRaw`
    SELECT ${day} AS date, automation_runs.status AS status, COUNT(*) AS total
    FROM automation_runs
    JOIN automations ON automations.id = automation_runs.automation_id
    WHERE automations.workspace_id = ${wsId}
      AND automation_runs.created_at BETWEEN ${range.from} AND ${range.to}
    GROUP BY date, automation_runs.status
    ORDER BY date
  `) as Row[]
  const byDate: Record<string, Record<string, number>> = {}
  const statuses = new Set<string>()
  const totals: Record<string, number> = {}
  for (const r of rows) {
    const status = str(r.status)
    statuses.add(status)
    ;(byDate[str(r.date)] ??= {})[status] = num(r.total)
    totals[status] = (totals[status] ?? 0) + num(r.total)
  }
  return {
    statuses: [...statuses],
    series: fillDateSeries(range, byDate, [...statuses]),
    /** Overall status donut in Reports/Automation/Index.jsx (summed client-side there). */
    totals: Object.entries(totals)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value),
  }
}

/** Runs / completed / failed per automation — AnalyticsService::automationRunsPerAutomation. */
export async function automationRunsPerAutomation(wsId: number, range: DateRange) {
  const rows = (await prisma.$queryRaw`
    SELECT automation_runs.automation_id AS automation_id,
           automations.uuid AS uuid,
           automations.name AS name,
           COUNT(*) AS runs,
           SUM(CASE WHEN automation_runs.status = 'completed' THEN 1 ELSE 0 END) AS completed,
           SUM(CASE WHEN automation_runs.status = 'failed' THEN 1 ELSE 0 END) AS failed
    FROM automation_runs
    JOIN automations ON automations.id = automation_runs.automation_id
    WHERE automations.workspace_id = ${wsId}
      AND automation_runs.created_at BETWEEN ${range.from} AND ${range.to}
    GROUP BY automation_runs.automation_id, automations.uuid, automations.name
    ORDER BY runs DESC
  `) as Row[]
  return rows.map((r) => ({
    automation_id: num(r.automation_id),
    uuid: str(r.uuid),
    name: str(r.name),
    runs: num(r.runs),
    completed: num(r.completed),
    failed: num(r.failed),
  }))
}

/** Most frequent error messages in run logs — AnalyticsService::automationTopErrors. */
export async function automationTopErrors(wsId: number, range: DateRange, limit = 10) {
  // `message` is TEXT; group on a prefix so MySQL can aggregate without a temp-table blowup.
  const rows = (await prisma.$queryRaw`
    SELECT LEFT(automation_run_logs.message, 512) AS message, COUNT(*) AS count
    FROM automation_run_logs
    JOIN automation_runs ON automation_runs.id = automation_run_logs.run_id
    JOIN automations ON automations.id = automation_runs.automation_id
    WHERE automations.workspace_id = ${wsId}
      AND automation_run_logs.result = 'error'
      AND automation_run_logs.created_at BETWEEN ${range.from} AND ${range.to}
    GROUP BY LEFT(automation_run_logs.message, 512)
    ORDER BY count DESC
    LIMIT ${limit}
  `) as Row[]
  return rows.map((r) => ({
    message: r.message == null || str(r.message) === "" ? "(no message)" : str(r.message),
    count: num(r.count),
  }))
}

// ── Social ──────────────────────────────────────────────────────────────────

/**
 * Posts per network in the window — AnalyticsService::socialPostsByNetwork.
 * Laravel tallies the raw `target_accounts` ids (so its chart is labelled with
 * account ids); the port resolves targets through the post→account pivot and
 * groups by the account's network, which is what the chart title promises.
 */
export async function socialPostsByNetwork(wsId: number, range: DateRange) {
  const rows = (await prisma.$queryRaw`
    SELECT a.network AS name, COUNT(*) AS value
    FROM social_media_post_accounts pa
    JOIN social_media_posts p ON p.id = pa.post_id
    JOIN social_media_accounts a ON a.id = pa.social_account_id
    WHERE p.workspace_id = ${wsId}
      AND a.workspace_id = ${wsId}
      AND p.created_at BETWEEN ${range.from} AND ${range.to}
    GROUP BY a.network
    ORDER BY value DESC
  `) as Row[]
  return rows.map((r) => ({ name: str(r.name), value: num(r.value) }))
}

/** Post status breakdown — AnalyticsService::socialPostsByStatus. */
export async function socialPostsByStatus(wsId: number, range: DateRange) {
  const groups = await prisma.socialMediaPost.groupBy({
    by: ["status"],
    where: { workspace_id: wsId, created_at: { gte: range.from, lte: range.to } },
    _count: { _all: true },
  })
  return groups.map((g) => ({ name: g.status as string, value: g._count._all }))
}

/** Latest posts, NOT range-scoped — SocialReportController's `$recentPosts` (limit 20). */
export async function recentSocialPosts(wsId: number, limit = 20) {
  return prisma.socialMediaPost.findMany({
    where: { workspace_id: wsId },
    orderBy: { created_at: "desc" },
    take: limit,
    select: {
      id: true,
      title: true,
      body: true,
      status: true,
      scheduled_at: true,
      published_at: true,
      post_url: true,
      accountTargets: { select: { socialAccount: { select: { network: true } } } },
    },
  })
}

// ── Onboarding nudge ────────────────────────────────────────────────────────

/** OnboardingService::STEPS — key → label, in nudge order. */
export const ONBOARDING_STEP_LABELS = {
  verify_email: "Verify your email address",
  choose_plan: "Choose a plan",
  connect_first_channel: "Connect your first messaging channel",
  import_first_contacts: "Import or add your first contacts",
  send_first_message: "Send your first message",
  train_first_chatbot: "Train an AI chatbot",
  connect_first_social_account: "Connect a social media account",
} as const

export type OnboardingKey = keyof typeof ONBOARDING_STEP_LABELS

/** STEP_ROUTES in Pages/client/Dashboard.jsx, mapped to the port's URLs. */
export const ONBOARDING_STEP_HREFS: Record<OnboardingKey, string | null> = {
  verify_email: null,
  choose_plan: "/app/pricing",
  connect_first_channel: "/app/inbox/setup",
  import_first_contacts: "/app/contacts",
  send_first_message: "/app/campaigns/create",
  train_first_chatbot: "/app/ai/chatbots",
  connect_first_social_account: "/app/social/accounts",
}

/**
 * Read-only view of OnboardingService::getProgress for the dashboard nudge:
 * a step is done when it was recorded in `onboarding_steps` OR the real-world
 * condition holds. Persisting auto-detected completions is the onboarding
 * module's job (it owns the write path); the dashboard never writes.
 */
export async function onboardingProgress(
  user: { id: number; email_verified_at: Date | null },
  wsId: number | null,
  hasPlan: boolean
) {
  const keys = Object.keys(ONBOARDING_STEP_LABELS) as OnboardingKey[]
  const exists = (p: Promise<unknown | null>) => p.then((row) => row !== null)
  const none = Promise.resolve(false)

  const [recorded, channel, contact, outbound, chatbot, social] = await Promise.all([
    prisma.onboardingStep.findMany({
      where: { user_id: user.id, completed: true },
      select: { step: true },
    }),
    wsId ? exists(prisma.channelAccount.findFirst({ where: { workspace_id: wsId }, select: { id: true } })) : none,
    wsId
      ? exists(prisma.contact.findFirst({ where: { workspace_id: wsId, deleted_at: null }, select: { id: true } }))
      : none,
    wsId
      ? exists(
          prisma.message.findFirst({
            where: { direction: "out", conversation: { workspace_id: wsId } },
            select: { id: true },
          })
        )
      : none,
    wsId
      ? exists(prisma.aiChatbot.findFirst({ where: { workspace_id: wsId, enabled: true }, select: { id: true } }))
      : none,
    wsId
      ? exists(prisma.socialMediaAccount.findFirst({ where: { workspace_id: wsId }, select: { id: true } }))
      : none,
  ])

  const manual = new Set(recorded.map((r) => r.step))
  const detected: Record<OnboardingKey, boolean> = {
    verify_email: user.email_verified_at !== null,
    choose_plan: hasPlan,
    connect_first_channel: channel,
    import_first_contacts: contact,
    send_first_message: outbound,
    train_first_chatbot: chatbot,
    connect_first_social_account: social,
  }

  const steps = keys.map((key) => ({
    key,
    label: ONBOARDING_STEP_LABELS[key],
    href: ONBOARDING_STEP_HREFS[key],
    completed: manual.has(key) || detected[key],
  }))
  const done = steps.filter((s) => s.completed).length
  return {
    steps,
    done,
    total: steps.length,
    percent: steps.length > 0 ? Math.round((done / steps.length) * 100) : 0,
    is_complete: done === steps.length,
    next_step: steps.find((s) => !s.completed) ?? null,
  }
}

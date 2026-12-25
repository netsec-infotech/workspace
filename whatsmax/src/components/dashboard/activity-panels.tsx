import Link from "next/link"
import { formatDistanceToNowStrict } from "date-fns"
import { Radio, Share2, type LucideIcon } from "lucide-react"
import { StatusBadge } from "@/components/reports/status-badge"
import { getT } from "@/lib/t"
import { cn } from "@/lib/utils"

export type RecentConversation = {
  uuid: string
  name: string
  channel: string | null
  status: string
  preview: string | null
  at: Date | null
  /** Unread inbound count — shown as a badge when above zero. */
  unread?: number
}

/** Last-touched conversations — the "what needs me now" half of the dashboard. */
export async function RecentConversations({ items }: { items: RecentConversation[] }) {
  const { t } = await getT()
  if (items.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">{t("dashboard.recent_conversations_empty")}</p>
    )
  }

  return (
    <ul className="divide-y">
      {items.map((item) => (
        <li key={item.uuid}>
          <Link
            href={`/app/inbox/${item.uuid}`}
            className="hover:bg-muted/50 focus-visible:ring-ring -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors outline-none focus-visible:ring-2"
          >
            <span className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-full text-[11px] font-medium">
              {initials(item.name)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate text-sm font-medium">{item.name}</span>
                {item.channel && (
                  <span className="text-muted-foreground shrink-0 text-[11px] capitalize">
                    {item.channel}
                  </span>
                )}
              </span>
              <span className="text-muted-foreground line-clamp-1 text-xs">
                {item.preview ?? t("inbox.no_messages_yet")}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-3">
              {item.unread !== undefined && item.unread > 0 && (
                <span
                  className="bg-primary text-primary-foreground rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold tabular-nums"
                  aria-label={t("dashboard.unread_count", { count: item.unread })}
                >
                  {item.unread > 99 ? "99+" : item.unread}
                </span>
              )}
              {item.at && (
                <span className="text-muted-foreground hidden text-xs sm:inline">
                  {formatDistanceToNowStrict(item.at, { addSuffix: true })}
                </span>
              )}
              <StatusBadge status={item.status} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export type ScheduledItem = {
  key: string
  kind: "campaign" | "post"
  title: string
  href: string
  status: string
  at: Date
}

const KIND_ICONS: Record<ScheduledItem["kind"], LucideIcon> = {
  campaign: Radio,
  post: Share2,
}

/** Everything queued to leave the workspace, campaigns and social posts merged. */
export async function UpcomingSchedule({ items }: { items: ScheduledItem[] }) {
  const { t } = await getT()
  if (items.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("dashboard.schedule_empty")}</p>
  }

  return (
    <ul className="divide-y">
      {items.map((item) => {
        const Icon = KIND_ICONS[item.kind]
        return (
          <li key={item.key}>
            <Link
              href={item.href}
              className="hover:bg-muted/50 focus-visible:ring-ring -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors outline-none focus-visible:ring-2"
            >
              <span className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-lg">
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{item.title}</span>
                <span className="text-muted-foreground text-xs">
                  {item.at.toLocaleString(undefined, {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </span>
              <StatusBadge status={item.status} />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

export type SnapshotItem = {
  label: string
  value: number
  href: string
  icon: LucideIcon
}

/**
 * All-time workspace totals. Deliberately above the date-range control: these
 * are not scoped by it, and a scoped and an unscoped number sitting in the same
 * band under one filter is how dashboards start lying.
 */
export function WorkspaceSnapshot({
  items,
  className,
}: {
  items: SnapshotItem[]
  className?: string
}) {
  return (
    <div
      className={cn(
        "bg-card shadow-soft grid grid-cols-2 divide-y rounded-xl border sm:grid-cols-4 sm:divide-x sm:divide-y-0",
        className
      )}
    >
      {items.map(({ label, value, href, icon: Icon }) => (
        <Link
          key={label}
          href={href}
          className="hover:bg-muted/40 focus-visible:ring-ring group flex items-center gap-3 px-4 py-3 transition-colors outline-none focus-visible:ring-2 first:rounded-t-xl last:rounded-b-xl sm:first:rounded-l-xl sm:first:rounded-tr-none sm:last:rounded-r-xl sm:last:rounded-bl-none"
        >
          <span className="text-muted-foreground group-hover:text-brand transition-colors">
            <Icon className="size-4" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block text-lg leading-tight font-semibold">
              {value.toLocaleString()}
            </span>
            <span className="text-muted-foreground block truncate text-xs">{label}</span>
          </span>
        </Link>
      ))}
    </div>
  )
}

export type LeaderboardAgent = {
  user_id: number
  name: string
  handled: number
  avg_first_response_min: number | null
}

/**
 * Agents ranked by conversations handled in the window — the dashboard's
 * "Agent leaderboard" table (AnalyticsService::agentLeaderboard). Bars are a
 * share of the top agent so the ranking reads without comparing digits.
 */
export async function AgentLeaderboard({ agents, limit = 6 }: { agents: LeaderboardAgent[]; limit?: number }) {
  const { t } = await getT()
  if (agents.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("client.no_agents")}</p>
  }

  const top = agents[0].handled
  return (
    <ol className="space-y-3">
      {agents.slice(0, limit).map((agent) => (
        <li key={agent.user_id} className="space-y-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-medium">{agent.name}</span>
            <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
              <span className="text-foreground text-sm">{agent.handled.toLocaleString()}</span>{" "}
              {t("client.handled")}
              {agent.avg_first_response_min !== null &&
                ` · ${t("dashboard.avg_reply_minutes", { minutes: agent.avg_first_response_min })}`}
            </span>
          </div>
          <div className="bg-muted h-1.5 w-full overflow-hidden rounded-full">
            <div
              className="bg-viz-1 h-full rounded-full"
              style={{ width: `${top > 0 ? Math.max(2, Math.round((agent.handled / top) * 100)) : 0}%` }}
            />
          </div>
        </li>
      ))}
    </ol>
  )
}

export type RecentCampaign = {
  uuid: string
  name: string
  channel: string
  status: string
  recipients: number
  created_at: Date
}

/** Latest campaigns — AnalyticsService::recentCampaigns; rows open the campaign report. */
export async function RecentCampaigns({ items }: { items: RecentCampaign[] }) {
  const { t } = await getT()
  if (items.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("client.no_campaigns")}</p>
  }

  return (
    <ul className="divide-y">
      {items.map((item) => (
        <li key={item.uuid}>
          <Link
            href={`/app/reports/campaigns/${item.uuid}`}
            className="hover:bg-muted/50 focus-visible:ring-ring -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors outline-none focus-visible:ring-2"
          >
            <span className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-lg">
              <Radio className="size-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{item.name}</span>
              <span className="text-muted-foreground text-xs capitalize">
                {item.channel} · {item.recipients.toLocaleString()}{" "}
                {item.recipients === 1 ? t("dashboard.recipient") : t("client.recipients")}
              </span>
            </span>
            <StatusBadge status={item.status} />
          </Link>
        </li>
      ))}
    </ul>
  )
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "?"
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase()
}

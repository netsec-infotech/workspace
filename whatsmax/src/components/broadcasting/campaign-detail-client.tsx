"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  ArrowLeft,
  BarChart2,
  Clock,
  ExternalLink,
  Loader2,
  Pause,
  Pencil,
  Play,
  Users,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { CampaignWizard } from "@/components/broadcasting/campaign-wizard"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { EmptyState } from "@/components/empty-state"
import { ExportButton } from "@/components/reports/export-button"
import { formatInTz } from "@/lib/format-tz"
import { useTranslation } from "react-i18next"
import { sanitizeHtml } from "@/lib/sanitize-html"

/**
 * Campaign Show page — port of Pages/Broadcasting/Campaigns/Show.jsx: status
 * actions, schedule countdown, delivery funnel bars, recent activity (with
 * failure reasons), details, full-report link, and live polling while the
 * campaign is queued/sending.
 */

export interface CampaignStats {
  total: number
  queued: number
  sent: number
  delivered: number
  read: number
  failed: number
  clicked?: number
  unsubscribed?: number
}

export interface RecipientSample {
  id: number
  contact_id: number
  status: string
  failed_reason: string | null
  sent_at: string | null
  delivered_at: string | null
  read_at: string | null
  updated_at: string | null
  contact: { first_name: string | null; last_name: string | null; phone_e164: string | null; email: string | null }
}

export interface CampaignView {
  uuid: string
  name: string
  channel: string
  status: string
  audience_type: string
  audience_ref: string | null
  schedule_at: string | null
  timezone: string | null
  created_at: string
  body: string
  template_name: string | null
}

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-slate-500/15 text-slate-600 dark:text-slate-300",
  queued: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  sending: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  paused: "bg-orange-500/15 text-orange-700 dark:text-orange-400",
  completed: "bg-green-500/15 text-green-700 dark:text-green-400",
  failed: "bg-red-500/15 text-red-700 dark:text-red-400",
  sent: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  delivered: "bg-green-500/15 text-green-700 dark:text-green-400",
  read: "bg-purple-500/15 text-purple-700 dark:text-purple-400",
}

// Show.jsx STATUS_LABEL_KEYS (+ recipient statuses mapped to the metric labels)
const STATUS_LABEL_KEYS: Record<string, string> = {
  draft: "campaign.status_draft",
  queued: "campaign.status_queued",
  sending: "campaign.status_sending",
  paused: "campaign.status_paused",
  completed: "campaign.status_completed",
  failed: "campaign.status_failed",
  sent: "campaign.metric_sent",
  delivered: "campaign.metric_delivered",
  read: "campaign.metric_read",
}

const AUDIENCE_LABEL_KEYS: Record<string, string> = {
  segment: "campaign.audience_segment",
  tag: "campaign.audience_tag",
  all: "campaign.audience_all_contacts",
  all_contacts: "campaign.audience_all_contacts",
  contact_list: "campaign.audience_all_contacts",
  csv: "campaign.audience_csv_upload",
  csv_upload: "campaign.audience_csv_upload",
}

function browserTz(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
  } catch {
    return "UTC"
  }
}

function calcCountdown(target: string | null, now: number): string | null {
  if (!target) return null
  const ms = new Date(target).getTime() - now
  if (ms <= 0) return null
  const total = Math.floor(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
}

/** A ticking clock (1s) while `active`; the countdown is derived from it in render. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [active])
  return now
}

export function CampaignDetailClient({
  campaign: initialCampaign,
  initialStats,
  initialSample,
}: {
  campaign: CampaignView
  initialStats: CampaignStats
  initialSample: RecipientSample[]
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [busy, setBusy] = useState<"launch" | "pause" | "resume" | null>(null)
  const [editing, setEditing] = useState(false)
  // Status patch from the last action (launch / pause / resume), timestamped so
  // a fresher poll result wins over it.
  const [local, setLocal] = useState<{ at: number; status: string; schedule_at: string | null } | null>(null)
  const userTz = browserTz()

  const initialLive = ["queued", "sending"].includes(local?.status ?? initialCampaign.status)

  // Auto-refresh while the campaign is actively sending (Show.jsx: 8s reload).
  const poll = useQuery({
    queryKey: ["campaign-show", initialCampaign.uuid],
    enabled: initialLive && !editing,
    refetchInterval: initialLive ? 8000 : false,
    queryFn: async () => {
      const res = await fetch(`/api/app/campaigns/${initialCampaign.uuid}`)
      if (!res.ok) throw new Error("reload failed")
      return (await res.json()) as {
        campaign: { status: string; schedule_at: string | null; timezone: string | null }
        stats: CampaignStats
        sample: RecipientSample[]
      }
    },
  })

  const polled = poll.data
  const useLocal = local && (!polled || local.at > poll.dataUpdatedAt)
  const campaign: CampaignView = {
    ...initialCampaign,
    ...(polled ? { status: polled.campaign.status, schedule_at: polled.campaign.schedule_at, timezone: polled.campaign.timezone } : {}),
    ...(useLocal ? { status: local.status, schedule_at: local.schedule_at } : {}),
  }
  const stats = polled?.stats ?? initialStats
  const sample = polled?.sample ?? initialSample
  const live = ["queued", "sending"].includes(campaign.status)

  const now = useNow(campaign.status === "queued" && !!campaign.schedule_at)
  const countdown = calcCountdown(campaign.status === "queued" && campaign.schedule_at ? campaign.schedule_at : null, now)

  async function act(action: "launch" | "pause" | "resume") {
    setBusy(action)
    try {
      const res = await fetch(`/api/app/campaigns/${campaign.uuid}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(body?.message || t(`campaign.toast_${action}_failed`))
        return
      }
      setLocal({ at: Date.now(), status: body.status ?? campaign.status, schedule_at: body.schedule_at ?? campaign.schedule_at })
      if (action === "launch") {
        toast.success(body.scheduled ? t("campaign.toast_scheduled") : t("campaign.toast_launched"))
      } else {
        toast.success(action === "pause" ? t("campaign.toast_paused") : t("campaign.toast_resumed"))
      }
      router.refresh()
    } finally {
      setBusy(null)
    }
  }

  const canEdit = ["draft", "paused"].includes(campaign.status)
  const total = stats.total || 1
  const metrics = [
    { key: "total", label: t("campaign.metric_total"), value: stats.total, color: "bg-neutral-500" },
    { key: "sent", label: t("campaign.metric_sent"), value: stats.sent, color: "bg-blue-500" },
    { key: "delivered", label: t("campaign.metric_delivered"), value: stats.delivered, color: "bg-green-500" },
    { key: "read", label: t("campaign.metric_read"), value: stats.read, color: "bg-purple-500" },
    { key: "failed", label: t("campaign.metric_failed"), value: stats.failed, color: "bg-red-500" },
  ]

  if (editing) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => setEditing(false)}>
          <ArrowLeft className="mr-2 h-4 w-4" /> {t("campaign.back_to_campaign")}
        </Button>
        <PageHeader title={t("campaign.edit_layout_title", { name: campaign.name })} />
        <PageOverview feature="campaign-detail" />
        <CampaignWizard
          uuid={campaign.uuid}
          mode="edit"
          onDone={() => {
            setEditing(false)
            router.refresh()
          }}
        />
      </div>
    )
  }

  const scheduleTz = campaign.timezone || userTz
  const scheduledLabel = campaign.schedule_at
    ? `${formatInTz(campaign.schedule_at, scheduleTz)} (${scheduleTz})${
        scheduleTz !== userTz ? ` · ${formatInTz(campaign.schedule_at, userTz)} (${userTz})` : ""
      }`
    : t("campaign.on_demand")
  const audienceLabel = AUDIENCE_LABEL_KEYS[campaign.audience_type]
    ? t(AUDIENCE_LABEL_KEYS[campaign.audience_type])
    : campaign.audience_type.replace("_", " ")

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" asChild className="-ml-2">
        <Link href="/app/campaigns">
          <ArrowLeft className="mr-2 h-4 w-4" /> {t("campaign.back_to_campaigns")}
        </Link>
      </Button>

      <PageHeader title={campaign.name} description={`${campaign.channel} · ${audienceLabel}`}>
        <Badge variant="secondary" className={`capitalize ${STATUS_COLORS[campaign.status] ?? ""}`}>
          {STATUS_LABEL_KEYS[campaign.status] ? t(STATUS_LABEL_KEYS[campaign.status]) : campaign.status}
        </Badge>
        <ExportButton href={`/api/app/reports/exports/campaign-recipients/${campaign.uuid}`} label={t("campaign.export_recipients")} />
        {canEdit && (
          <Button variant="outline" onClick={() => setEditing(true)}>
            <Pencil className="mr-2 h-4 w-4" /> {t("common.edit")}
          </Button>
        )}
        <Button variant="outline" asChild>
          <Link href={`/app/reports/campaigns/${campaign.uuid}`}>
            <BarChart2 className="mr-2 h-4 w-4" /> {t("campaign.full_report")} <ExternalLink className="ml-1 h-3 w-3" />
          </Link>
        </Button>
        {campaign.status === "draft" && (
          <Button onClick={() => act("launch")} disabled={busy !== null} className="bg-green-600 text-white hover:bg-green-700">
            {busy === "launch" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
            {campaign.schedule_at && new Date(campaign.schedule_at).getTime() > now ? t("campaign.schedule") : t("campaign.launch")}
          </Button>
        )}
        {["queued", "sending"].includes(campaign.status) && (
          <Button variant="outline" onClick={() => act("pause")} disabled={busy !== null}>
            {busy === "pause" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Pause className="mr-2 h-4 w-4" />}
            {t("campaign.pause")}
          </Button>
        )}
        {campaign.status === "paused" && (
          <Button onClick={() => act("resume")} disabled={busy !== null} className="bg-green-600 text-white hover:bg-green-700">
            {busy === "resume" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
            {t("campaign.resume")}
          </Button>
        )}
      </PageHeader>

      <PageOverview feature="campaign-detail" />

      {countdown && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800 dark:border-blue-800 dark:bg-blue-900/20 dark:text-blue-200">
          <Clock className="h-4 w-4" />
          <span>
            {t("campaign.sending_in")} <span className="font-mono font-semibold">{countdown}</span> ({scheduleTz})
          </span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BarChart2 className="h-4 w-4" /> {t("campaign.delivery_report")}
            {live && <Loader2 className="text-muted-foreground h-3.5 w-3.5 animate-spin" />}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {stats.total === 0 ? (
            <EmptyState
              icon={Users}
              title={t("campaign.no_recipients_title")}
              description={t("campaign.no_recipients_desc")}
            />
          ) : (
            <div className="space-y-3">
              {metrics.map((m) => {
                const pct = m.key === "total" ? 100 : Math.round((m.value / total) * 100)
                return (
                  <div key={m.key}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span>{m.label}</span>
                      <span className="font-medium">
                        {m.value} <span className="text-muted-foreground font-normal">({pct}%)</span>
                      </span>
                    </div>
                    <div className="bg-muted h-2 rounded-full">
                      <div className={`h-2 rounded-full ${m.color} transition-all`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {sample.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("campaign.recent_activity")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="bg-card overflow-hidden rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("campaign.col_contact")}</TableHead>
                    <TableHead>{t("campaign.col_status")}</TableHead>
                    <TableHead>{t("campaign.col_last_update")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sample.map((r) => {
                    const c = r.contact
                    const name = `${c.first_name ?? ""} ${c.last_name ?? ""}`.trim() || c.phone_e164 || c.email || `#${r.contact_id}`
                    const last = r.read_at || r.delivered_at || r.sent_at || r.updated_at
                    return (
                      <TableRow key={r.id}>
                        <TableCell>
                          <div>{name}</div>
                          <div className="text-muted-foreground text-xs">{c.phone_e164 || c.email}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className={`capitalize ${STATUS_COLORS[r.status] ?? ""}`}>
                            {STATUS_LABEL_KEYS[r.status] ? t(STATUS_LABEL_KEYS[r.status]) : r.status}
                          </Badge>
                          {r.status === "failed" && r.failed_reason && (
                            <div className="mt-1 max-w-[220px] truncate text-xs text-red-600 dark:text-red-400" title={r.failed_reason}>
                              {r.failed_reason}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-xs">{last ? formatInTz(last, userTz) : "—"}</TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("campaign.details")}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
            <Detail k={t("campaign.col_channel")} v={campaign.channel} />
            <Detail k={t("campaign.audience")} v={`${audienceLabel}${campaign.audience_ref ? ` · ${campaign.audience_ref}` : ""}`} />
            <Detail k={t("campaign.col_scheduled")} v={scheduledLabel} />
            <Detail k={t("campaign.created")} v={formatInTz(campaign.created_at, userTz)} />
            {campaign.template_name && <Detail k={t("campaign.template")} v={campaign.template_name} />}
          </dl>
          {campaign.channel !== "whatsapp" && campaign.body && (
            <div className="mt-4">
              <div className="text-muted-foreground mb-1 text-xs font-medium">{t("campaign.message")}</div>
              {campaign.channel === "email" ? (
                <div className="prose prose-sm dark:prose-invert max-h-72 max-w-none overflow-auto rounded-lg border p-3" dangerouslySetInnerHTML={{ __html: sanitizeHtml(campaign.body) }} />
              ) : (
                <p className="rounded-lg border p-3 text-sm whitespace-pre-wrap">{campaign.body}</p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function Detail({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex gap-3">
      <dt className="text-muted-foreground w-28 shrink-0 font-medium">{k}</dt>
      <dd className="capitalize">{v}</dd>
    </div>
  )
}

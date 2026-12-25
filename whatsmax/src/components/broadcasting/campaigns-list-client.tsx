"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { BarChart2, Mail, MessageSquare, Pause, Pencil, Play, Plus, Radio, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { PageHeader } from "@/components/page-header"
import { useTimezone } from "@/components/layouts/timezone-provider"
import { PageOverview } from "@/components/page-overview"
import { EmptyState } from "@/components/empty-state"
import { formatInTz } from "@/lib/format-tz"
import { useTranslation } from "react-i18next"

/**
 * Campaign index — port of Pages/Broadcasting/Campaigns/Index.jsx: channel +
 * status filters, 25/page pagination, recipients / delivered% / scheduled
 * columns, inline report / edit / launch / pause / resume / delete actions,
 * delete confirmation and a 10s auto-refresh while any campaign is live.
 */

export interface CampaignListRow {
  uuid: string
  name: string
  channel: string
  status: string
  audience_type: string
  totals_json: Record<string, number | string>
  schedule_at: string | null
  timezone: string | null
  created_at: string
}

export interface CampaignListMeta {
  total: number
  page: number
  per_page: number
  last_page: number
}

const STATUS: Record<string, string> = {
  draft: "bg-slate-500/15 text-slate-600 dark:text-slate-300",
  queued: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  sending: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  completed: "bg-green-500/15 text-green-700 dark:text-green-400",
  failed: "bg-red-500/15 text-red-700 dark:text-red-400",
  paused: "bg-orange-500/15 text-orange-700 dark:text-orange-400",
}

const CHANNEL_LABELS: Record<string, string> = { whatsapp: "WhatsApp", sms: "SMS", email: "Email" }
const CHANNEL_ICON: Record<string, typeof MessageSquare> = { whatsapp: MessageSquare, sms: MessageSquare, email: Mail }
const STATUSES = ["draft", "queued", "sending", "paused", "completed", "failed"]
// Index.jsx STATUS_LABEL_KEYS
const STATUS_LABEL_KEYS: Record<string, string> = {
  draft: "campaign.status_draft",
  queued: "campaign.status_queued",
  sending: "campaign.status_sending",
  paused: "campaign.status_paused",
  completed: "campaign.status_completed",
  failed: "campaign.status_failed",
}

export function CampaignsListClient({
  campaigns,
  meta,
  filters,
}: {
  campaigns: CampaignListRow[]
  meta: CampaignListMeta
  filters: { channel?: string; status?: string }
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const searchParams = useSearchParams()
  const [pendingDelete, setPendingDelete] = useState<CampaignListRow | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  // users.timezone (Laravel's shared `timezone` prop) — not the browser's.
  const userTz = useTimezone()

  function navigate(patch: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString())
    for (const [k, v] of Object.entries(patch)) {
      if (v) params.set(k, v)
      else params.delete(k)
    }
    const qs = params.toString()
    router.push(`/app/campaigns${qs ? `?${qs}` : ""}`)
  }

  // Auto-refresh while any campaign is actively sending so totals tick up.
  const liveCount = campaigns.filter((c) => ["queued", "sending"].includes(c.status)).length
  useEffect(() => {
    if (liveCount === 0) return
    const id = setInterval(() => router.refresh(), 10000)
    return () => clearInterval(id)
  }, [liveCount, router])

  async function act(uuid: string, action: "launch" | "pause" | "resume") {
    setBusy(uuid)
    try {
      const res = await fetch(`/api/app/campaigns/${uuid}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(body?.message || t(`campaign.toast_${action}_failed`))
        return
      }
      toast.success(
        action === "launch"
          ? body.scheduled
            ? t("campaign.toast_scheduled")
            : t("campaign.toast_launched")
          : action === "pause"
            ? t("campaign.toast_paused")
            : t("campaign.toast_resumed")
      )
      router.refresh()
    } finally {
      setBusy(null)
    }
  }

  async function remove() {
    if (!pendingDelete) return
    const res = await fetch(`/api/app/campaigns/${pendingDelete.uuid}`, { method: "DELETE" })
    setPendingDelete(null)
    if (res.ok) {
      toast.success(t("campaign.toast_deleted"))
      router.refresh()
    } else {
      const body = await res.json().catch(() => ({}))
      toast.error(body?.message || t("campaign.toast_delete_failed"))
    }
  }

  const hasFilters = !!(filters.channel || filters.status)

  return (
    <div className="space-y-6">
      <PageHeader title={t("campaign.title")} description={t("campaign.subtitle")}>
        <Button asChild>
          <Link href="/app/campaigns/create">
            <Plus className="mr-2 h-4 w-4" /> {t("campaign.new_campaign")}
          </Link>
        </Button>
      </PageHeader>

      <PageOverview feature="campaigns" />

      <div className="flex flex-wrap gap-2">
        <Select value={filters.channel ?? "all"} onValueChange={(v) => navigate({ channel: v === "all" ? null : v, page: null })}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("campaign.all_channels")}</SelectItem>
            {Object.entries(CHANNEL_LABELS).map(([k, label]) => (
              <SelectItem key={k} value={k}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filters.status ?? "all"} onValueChange={(v) => navigate({ status: v === "all" ? null : v, page: null })}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("campaign.all_statuses")}</SelectItem>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {t(STATUS_LABEL_KEYS[s])}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {campaigns.length === 0 ? (
        <EmptyState
          icon={Radio}
          title={hasFilters ? t("campaign.empty_filtered_title") : t("campaign.empty_title")}
          description={hasFilters ? t("campaign.empty_filtered_desc") : t("campaign.empty_desc")}
          action={
            hasFilters ? (
              <Button variant="outline" onClick={() => navigate({ channel: null, status: null, page: null })}>
                {t("campaign.clear_filters")}
              </Button>
            ) : (
              <Button asChild>
                <Link href="/app/campaigns/create">
                  <Plus className="mr-2 h-4 w-4" /> {t("campaign.new_campaign")}
                </Link>
              </Button>
            )
          }
        />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("campaign.col_campaign")}</TableHead>
                <TableHead>{t("campaign.col_channel")}</TableHead>
                <TableHead>{t("campaign.col_status")}</TableHead>
                <TableHead>{t("campaign.col_recipients")}</TableHead>
                <TableHead>{t("campaign.col_delivered")}</TableHead>
                <TableHead>{t("campaign.col_scheduled")}</TableHead>
                <TableHead className="w-36" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {campaigns.map((c) => {
                const Icon = CHANNEL_ICON[c.channel] ?? MessageSquare
                const total = Number(c.totals_json.total ?? 0)
                const delivered = Number(c.totals_json.delivered ?? 0)
                const deliveredPct = total > 0 ? Math.round((delivered / total) * 100) : 0
                const live = ["queued", "sending"].includes(c.status)
                const canEdit = ["draft", "paused"].includes(c.status)
                const disabled = busy === c.uuid
                return (
                  <TableRow key={c.uuid}>
                    <TableCell>
                      <Link href={`/app/campaigns/${c.uuid}`} className="font-medium hover:underline">
                        {c.name}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <span className="flex items-center gap-1.5">
                        <Icon className="h-4 w-4" /> {CHANNEL_LABELS[c.channel] ?? c.channel}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className={STATUS[c.status]}>
                        {STATUS_LABEL_KEYS[c.status] ? t(STATUS_LABEL_KEYS[c.status]) : c.status}
                      </Badge>
                      {live && (
                        <span className="ml-2 inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-300">
                          <span className="relative flex h-2 w-2">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
                            <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500" />
                          </span>
                          {t("campaign.live")}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>{total}</TableCell>
                    <TableCell>
                      {delivered} ({deliveredPct}%)
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {c.schedule_at ? <span title={c.timezone || userTz}>{formatInTz(c.schedule_at, c.timezone || userTz)}</span> : "—"}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-0.5">
                        <IconLink href={`/app/reports/campaigns/${c.uuid}`} title={t("campaign.view_full_report")}>
                          <BarChart2 className="h-4 w-4" />
                        </IconLink>
                        {canEdit && (
                          <IconLink href={`/app/campaigns/${c.uuid}`} title={t("common.edit")}>
                            <Pencil className="h-4 w-4" />
                          </IconLink>
                        )}
                        {c.status === "draft" && (
                          <IconButton title={t("campaign.launch")} disabled={disabled} onClick={() => act(c.uuid, "launch")} hover="hover:text-green-600">
                            <Play className="h-4 w-4" />
                          </IconButton>
                        )}
                        {live && (
                          <IconButton title={t("campaign.pause")} disabled={disabled} onClick={() => act(c.uuid, "pause")} hover="hover:text-orange-500">
                            <Pause className="h-4 w-4" />
                          </IconButton>
                        )}
                        {c.status === "paused" && (
                          <IconButton title={t("campaign.resume")} disabled={disabled} onClick={() => act(c.uuid, "resume")} hover="hover:text-green-600">
                            <Play className="h-4 w-4" />
                          </IconButton>
                        )}
                        {c.status === "draft" && (
                          <IconButton title={t("common.delete")} disabled={disabled} onClick={() => setPendingDelete(c)} hover="hover:text-red-500">
                            <Trash2 className="h-4 w-4" />
                          </IconButton>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {meta.last_page > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            {t("pagination.page_of", { current: meta.page, last: meta.last_page })} · {t("campaign.n_campaigns", { count: meta.total })}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={meta.page <= 1} onClick={() => navigate({ page: String(meta.page - 1) })}>
              {t("common.previous")}
            </Button>
            <Button variant="outline" size="sm" disabled={meta.page >= meta.last_page} onClick={() => navigate({ page: String(meta.page + 1) })}>
              {t("common.next")}
            </Button>
          </div>
        </div>
      )}

      <AlertDialog open={pendingDelete !== null} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("campaign.delete_confirm")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("campaign.delete_confirm_desc", { name: pendingDelete?.name ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={remove} className="bg-destructive text-white hover:bg-destructive/90">
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function IconLink({ href, title, children }: { href: string; title: string; children: React.ReactNode }) {
  return (
    <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-primary h-8 w-8" asChild title={title}>
      <Link href={href}>{children}</Link>
    </Button>
  )
}

function IconButton({
  title,
  onClick,
  disabled,
  hover,
  children,
}: {
  title: string
  onClick: () => void
  disabled?: boolean
  hover: string
  children: React.ReactNode
}) {
  return (
    <Button variant="ghost" size="icon" className={`text-muted-foreground h-8 w-8 ${hover}`} title={title} onClick={onClick} disabled={disabled}>
      {children}
    </Button>
  )
}

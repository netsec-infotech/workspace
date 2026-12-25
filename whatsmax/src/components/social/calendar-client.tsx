"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter, usePathname } from "next/navigation"
import { useTranslation } from "react-i18next"
import { ChevronLeft, ChevronRight, Plus, Pencil, Filter, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { AccountAvatar } from "@/components/social/account-pill"
import { NETWORK_LABELS, SocialBrandIcon, type SocialNetwork } from "@/components/social/networks"
import { dayKeyInTz, formatInTz } from "@/modules/social/tz"

export interface CalendarPost {
  id: number
  title: string | null
  body: string
  status: string
  scheduled_at: string
  timezone: string | null
  networks: string[]
}

export interface CalendarAccount {
  id: number
  network: string
  name: string | null
  picture_url: string | null
}

export interface CalendarFilters {
  status?: string
  account_id?: string
  network?: string
}

const STATUS_COLOR: Record<string, string> = {
  scheduled: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
  published: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
  publishing: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300",
  failed: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
  draft: "bg-muted text-muted-foreground",
}

// Label keys resolved with t() at render time (Calendar.jsx STATUS_OPTIONS labelKey).
const STATUS_OPTIONS = [
  { value: "scheduled", labelKey: "social.status_scheduled" },
  { value: "published", labelKey: "social.status_published" },
  { value: "publishing", labelKey: "social.status_publishing" },
  { value: "draft", labelKey: "social.status_draft" },
  { value: "failed", labelKey: "social.status_failed" },
]

const STATUS_KEYS: Record<string, string> = Object.fromEntries(
  STATUS_OPTIONS.map((o) => [o.value, o.labelKey])
)

const ALL = "__all__"

const DAY_KEYS = [
  "social.day_sun",
  "social.day_mon",
  "social.day_tue",
  "social.day_wed",
  "social.day_thu",
  "social.day_fri",
  "social.day_sat",
]
const MONTH_KEYS = [
  "social.month_january",
  "social.month_february",
  "social.month_march",
  "social.month_april",
  "social.month_may",
  "social.month_june",
  "social.month_july",
  "social.month_august",
  "social.month_september",
  "social.month_october",
  "social.month_november",
  "social.month_december",
]

function buildGrid(year: number, month: number): (number | null)[][] {
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const grid: (number | null)[][] = []
  let day = 1
  for (let week = 0; week < 6; week++) {
    const row: (number | null)[] = []
    for (let d = 0; d < 7; d++) {
      if ((week === 0 && d < firstDay) || day > daysInMonth) row.push(null)
      else row.push(day++)
    }
    grid.push(row)
    if (day > daysInMonth) break
  }
  return grid
}

function fmtMonth(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

/** `?month=…&status=…` — filters are preserved across month navigation (Calendar.jsx buildUrl). */
function buildQuery(month: string, filters: CalendarFilters): string {
  const params = new URLSearchParams({ month })
  if (filters.status) params.set("status", filters.status)
  if (filters.account_id) params.set("account_id", filters.account_id)
  if (filters.network) params.set("network", filters.network)
  return `?${params.toString()}`
}

export function CalendarClient({
  posts,
  accounts,
  month,
  filters,
  userTimezone,
}: {
  posts: CalendarPost[]
  accounts: CalendarAccount[]
  month: string
  filters: CalendarFilters
  userTimezone: string
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const pathname = usePathname()
  const [year, monthIdx] = month.split("-").map(Number)
  const grid = buildGrid(year, monthIdx - 1)
  const [selectedDay, setSelectedDay] = useState<number | null>(null)

  // Group posts by day-of-month in the USER's timezone, not the browser's.
  const postsByDay = posts.reduce<Record<number, CalendarPost[]>>((acc, post) => {
    const key = dayKeyInTz(post.scheduled_at, userTimezone)
    if (!key.startsWith(month)) return acc
    const day = Number(key.slice(8, 10))
    ;(acc[day] ??= []).push(post)
    return acc
  }, {})

  const prevMonth = new Date(year, monthIdx - 2, 1)
  const nextMonth = new Date(year, monthIdx, 1)
  const hasActiveFilters = !!(filters.status || filters.account_id || filters.network)
  const networks = [...new Set(accounts.map((a) => a.network))]
  const selectedAccount = accounts.find((a) => String(a.id) === filters.account_id) ?? null

  function go(nextMonth: string, nextFilters: CalendarFilters) {
    router.push(`${pathname}${buildQuery(nextMonth, nextFilters)}`)
  }

  function applyFilter(patch: CalendarFilters) {
    go(month, { ...filters, ...patch })
  }

  const dayPosts = selectedDay ? (postsByDay[selectedDay] ?? []) : []
  const monthLabel = t(MONTH_KEYS[monthIdx - 1])

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("social.calendar_title")}
        description={t("social.calendar_subtitle")}
      >
        <Button asChild>
          <Link href="/app/social/composer">
            <Plus className="mr-2 h-4 w-4" /> {t("social.new_post")}
          </Link>
        </Button>
      </PageHeader>

      <PageOverview feature="social-calendar" />

      {/* Filters — SocialPostController@calendar (status, network, account_id) */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground flex items-center gap-1 text-xs font-medium">
          <Filter className="h-3.5 w-3.5" /> {t("social.filter_label")}
        </span>
        <Select value={filters.status ?? ALL} onValueChange={(v) => applyFilter({ status: v === ALL ? undefined : v })}>
          <SelectTrigger className="h-8 w-36 text-xs">
            <SelectValue placeholder={t("social.status_all")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("social.status_all")}</SelectItem>
            {STATUS_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {t(o.labelKey)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {/* Network and profile filters are mutually exclusive, as in Calendar.jsx. */}
        <Select
          value={filters.network ?? ALL}
          onValueChange={(v) => applyFilter({ network: v === ALL ? undefined : v, account_id: undefined })}
        >
          <SelectTrigger className="h-8 w-40 text-xs">
            <SelectValue placeholder={t("social.all_networks")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("social.all_networks")}</SelectItem>
            {networks.map((n) => (
              <SelectItem key={n} value={n}>
                <span className="flex items-center gap-1.5">
                  <SocialBrandIcon network={n} className="h-3.5 w-3.5" />
                  {NETWORK_LABELS[n as SocialNetwork] ?? n}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={filters.account_id ?? ALL}
          onValueChange={(v) => applyFilter({ account_id: v === ALL ? undefined : v, network: undefined })}
        >
          <SelectTrigger className="h-8 min-w-36 text-xs">
            {selectedAccount ? (
              <span className="flex items-center gap-1.5">
                <AccountAvatar
                  network={selectedAccount.network}
                  name={selectedAccount.name}
                  pictureUrl={selectedAccount.picture_url}
                  size="h-4 w-4"
                />
                <span className="max-w-[110px] truncate">{selectedAccount.name}</span>
              </span>
            ) : (
              <SelectValue placeholder={t("social.all_profiles")} />
            )}
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("social.all_profiles")}</SelectItem>
            {accounts.map((a) => (
              <SelectItem key={a.id} value={String(a.id)}>
                <span className="flex items-center gap-2">
                  <AccountAvatar network={a.network} name={a.name} pictureUrl={a.picture_url} />
                  <span className="truncate">{a.name}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {hasActiveFilters && (
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => go(month, {})}>
            <X className="mr-1 h-3 w-3" /> {t("social.clear")}
          </Button>
        )}
      </div>

      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" onClick={() => go(fmtMonth(prevMonth), filters)}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="font-semibold">
          {monthLabel} {year}
        </span>
        <Button variant="outline" size="icon" onClick={() => go(fmtMonth(nextMonth), filters)}>
          <ChevronRight className="h-4 w-4" />
        </Button>
        {hasActiveFilters && (
          <Badge variant="outline" className="text-primary border-primary/40">
            {t("social.filtered")}
          </Badge>
        )}
        <span className="text-muted-foreground ml-auto text-xs">{userTimezone.replace(/_/g, " ")}</span>
      </div>

      <div className="overflow-hidden rounded-lg border">
        <div className="grid grid-cols-7 border-b">
          {DAY_KEYS.map((d) => (
            <div
              key={d}
              className="text-muted-foreground px-2 py-2 text-center text-xs font-semibold uppercase"
            >
              {t(d)}
            </div>
          ))}
        </div>
        {grid.map((week, wi) => (
          <div key={wi} className="grid grid-cols-7 border-b last:border-0">
            {week.map((day, di) => {
              const dp = day ? (postsByDay[day] ?? []) : []
              return (
                <button
                  key={di}
                  type="button"
                  disabled={!day}
                  onClick={() => day && dp.length > 0 && setSelectedDay(day)}
                  className={`min-h-[92px] border-r p-1.5 text-left align-top last:border-0 ${
                    day ? "hover:bg-muted/50" : "bg-muted/30 cursor-default"
                  } ${dp.length > 0 ? "cursor-pointer" : "cursor-default"}`}
                >
                  {day && (
                    <>
                      <p className="text-muted-foreground mb-1 text-xs">{day}</p>
                      <div className="space-y-0.5">
                        {dp.slice(0, 3).map((post) => (
                          <span
                            key={post.id}
                            title={post.title ?? t(STATUS_KEYS[post.status] ?? "social.post_fallback")}
                            className={`block truncate rounded px-1.5 py-0.5 text-xs ${STATUS_COLOR[post.status] ?? ""}`}
                          >
                            {post.title || post.body || t("social.post_fallback")}
                          </span>
                        ))}
                        {dp.length > 3 && (
                          <span className="text-muted-foreground text-[11px]">
                            {t("social.more_count", { count: dp.length - 3 })}
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </button>
              )
            })}
          </div>
        ))}
      </div>

      <Dialog open={selectedDay !== null} onOpenChange={(v) => !v && setSelectedDay(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {selectedDay
                ? t("social.day_dialog_title", { month: monthLabel, day: selectedDay, year })
                : ""}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {dayPosts.map((post) => (
              <div key={post.id} className="rounded-lg border p-3">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <Badge variant="secondary" className="capitalize">
                    {t(STATUS_KEYS[post.status] ?? "social.post_fallback")}
                  </Badge>
                  <span className="text-muted-foreground text-xs">
                    {formatInTz(post.scheduled_at, post.timezone || userTimezone)}
                  </span>
                </div>
                {post.title && <p className="text-sm font-semibold">{post.title}</p>}
                <p className="text-muted-foreground line-clamp-2 text-sm">{post.body}</p>
                <div className="mt-2 flex items-center gap-2">
                  {post.networks.map((n) => (
                    <SocialBrandIcon key={n} network={n} className="h-3.5 w-3.5" />
                  ))}
                  <Button variant="outline" size="sm" className="ml-auto" asChild>
                    <Link href={`/app/social/posts?status=${post.status}`}>{t("social.view_in_posts")}</Link>
                  </Button>
                  {["draft", "scheduled", "failed"].includes(post.status) && (
                    <Button variant="outline" size="sm" asChild>
                      <Link href={`/app/social/posts/${post.id}/edit`}>
                        <Pencil className="mr-1.5 h-3.5 w-3.5" /> {t("common.edit")}
                      </Link>
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

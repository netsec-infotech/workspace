"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { Bell, CheckCheck } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { usePusherChannel } from "@/hooks/use-pusher"
import { CHANNELS, EVENTS } from "@/lib/pusher.client"
import { canonicalType, describeNotification } from "@/lib/notification-types"
import { formatInTz } from "@/lib/format-tz"
import { cn } from "@/lib/utils"
import { useTimezone } from "./timezone-provider"

/**
 * Topbar notification bell — port of Components/Topbar.jsx:52-198 +
 * Layouts/ClientLayout.jsx:109-140:
 *  - dropdown with the 10 most recent notifications (`/notifications/recent`),
 *    "mark all read" and "view all";
 *  - live unread badge, toast (typed title + "View" action) and an OS-level
 *    browser notification (when off the inbox/dashboard) from the user's private
 *    realtime channel `private-user.{id}`.
 */

interface BellRow {
  id: string
  type: string
  data: Record<string, unknown> | null
  read_at: string | null
  created_at: string
}

interface BroadcastPayload {
  id?: string | null
  type?: string
  data?: Record<string, unknown>
  created_at?: string
}

/** useOneSignal.js isOnInboxOrDashboard(). */
function isOnInboxOrDashboard(pathname: string): boolean {
  return pathname.startsWith("/app/inbox") || pathname === "/app" || pathname === "/app/dashboard"
}

/** useOneSignal.js showBrowserNotification(). */
function showBrowserNotification(title: string, body: string, url: string | null) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return
  try {
    const n = new Notification(title, { body, icon: "/favicon.ico" })
    if (url) {
      n.onclick = () => {
        window.focus()
        window.location.href = url
      }
    }
  } catch {
    // Blocked in iframes or unsupported contexts — ignore silently.
  }
}

export function NotificationBell({
  userId,
  initialUnread,
}: {
  userId: number
  initialUnread: number
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const pathname = usePathname()
  const timezone = useTimezone()
  const [open, setOpen] = useState(false)
  const [unread, setUnread] = useState(initialUnread)
  const [rows, setRows] = useState<BellRow[]>([])
  const [loading, setLoading] = useState(false)

  // Re-sync with the server-rendered count on navigation (derived-state
  // pattern: adjust during render instead of in an effect).
  const [seenInitial, setSeenInitial] = useState(initialUnread)
  if (initialUnread !== seenInitial) {
    setSeenInitial(initialUnread)
    setUnread(initialUnread)
  }

  const refreshCount = useCallback(async () => {
    const res = await fetch("/api/app/notifications/unread-count").catch(() => null)
    if (!res?.ok) return
    const body = await res.json().catch(() => null)
    if (typeof body?.count === "number") setUnread(body.count)
  }, [])

  const loadRecent = useCallback(async () => {
    setLoading(true)
    const res = await fetch("/api/app/notifications/recent").catch(() => null)
    setLoading(false)
    if (!res?.ok) return
    const body = await res.json().catch(() => null)
    if (Array.isArray(body)) setRows(body as BellRow[])
  }, [])

  // The notifications page tells us when it changed read state.
  useEffect(() => {
    const onChanged = () => void refreshCount()
    window.addEventListener("notifications:changed", onChanged)
    return () => window.removeEventListener("notifications:changed", onChanged)
  }, [refreshCount])

  usePusherChannel(CHANNELS.user(userId), {
    [EVENTS.notification]: (raw) => {
      const payload = (raw ?? {}) as BroadcastPayload
      const copy = describeNotification(payload.type, payload.data)
      // ClientLayout.jsx: t('ui.notif_' + type), falling back to the catalogue title.
      const title = t(`ui.notif_${canonicalType(payload.type || (payload.data?.type as string))}`, {
        defaultValue: copy.title,
      })
      setUnread((n) => n + 1)
      if (open) void loadRecent()

      toast(title, {
        description: copy.body || t("ui.new_notification_body"),
        action: copy.url
          ? { label: t("common.view"), onClick: () => router.push(copy.url as string) }
          : undefined,
      })

      if (!isOnInboxOrDashboard(pathname)) {
        showBrowserNotification(title, copy.body, copy.url)
      }
    },
  })

  async function markAllRead() {
    const res = await fetch("/api/app/notifications/read-all", { method: "POST" })
    if (!res.ok) {
      toast.error(t("ui.notifications_update_failed"))
      return
    }
    setUnread(0)
    setRows((prev) => prev.map((r) => ({ ...r, read_at: r.read_at ?? new Date().toISOString() })))
    setOpen(false)
    router.refresh()
  }

  async function openRow(row: BellRow, url: string | null) {
    if (!row.read_at) {
      setUnread((n) => Math.max(0, n - 1))
      setRows((prev) =>
        prev.map((r) => (r.id === row.id ? { ...r, read_at: new Date().toISOString() } : r))
      )
      void fetch(`/api/app/notifications/${row.id}/read`, { method: "POST" })
    }
    if (url) {
      setOpen(false)
      router.push(url)
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) void loadRecent()
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t("ui.notifications")}
          className="text-muted-foreground hover:bg-muted hover:text-foreground relative flex size-9 items-center justify-center rounded-md transition-colors"
        >
          <Bell className="size-[18px]" />
          {unread > 0 && (
            <span className="bg-primary text-primary-foreground absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-none font-bold tabular-nums">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 overflow-hidden p-0">
        <div className="flex items-center justify-between border-b px-4 py-2.5">
          <span className="text-sm font-semibold">{t("ui.notifications")}</span>
          {unread > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              className="text-primary flex items-center gap-1 text-xs hover:underline"
            >
              <CheckCheck className="size-3.5" /> {t("ui.mark_all_read")}
            </button>
          )}
        </div>

        <div className="max-h-80 divide-y overflow-y-auto">
          {rows.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">
              {loading ? t("common.loading") : t("ui.no_recent_notifications")}
            </p>
          ) : (
            rows.map((row) => {
              const rowType = row.type.includes("\\") ? null : row.type
              const copy = describeNotification(rowType, row.data)
              const title = t(`ui.notif_${canonicalType(rowType || (row.data?.type as string))}`, {
                defaultValue: copy.title,
              })
              return (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => openRow(row, copy.url)}
                  className={cn(
                    "hover:bg-muted/60 block w-full px-4 py-3 text-left text-sm transition-colors",
                    row.read_at ? "opacity-60" : "bg-primary/5"
                  )}
                >
                  <p className="font-medium">{title}</p>
                  {copy.body && (
                    <p className="text-muted-foreground truncate text-xs">{copy.body}</p>
                  )}
                  <p className="text-muted-foreground/80 mt-0.5 text-[11px]">
                    {formatInTz(row.created_at, timezone)}
                  </p>
                </button>
              )
            })
          )}
        </div>

        <div className="border-t px-4 py-2 text-center">
          <Link
            href="/app/notifications"
            onClick={() => setOpen(false)}
            className="text-primary text-xs hover:underline"
          >
            {t("ui.view_all_notifications")}
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  )
}

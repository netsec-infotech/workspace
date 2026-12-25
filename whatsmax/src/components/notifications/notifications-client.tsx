"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { Bell, Check, CheckCheck, Settings2, Trash2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { EmptyState } from "@/components/empty-state"
import { PushToggle } from "@/components/notifications/push-toggle"
import { useTimezone } from "@/components/layouts/timezone-provider"
import { formatInTz } from "@/lib/format-tz"
import { canonicalType } from "@/lib/notification-types"

/** Tells the topbar bell to re-read its unread count. */
function notifyBell() {
  window.dispatchEvent(new Event("notifications:changed"))
}

export interface NotificationRow {
  id: string
  title: string | null
  message: string | null
  url: string | null
  type: string
  read_at: string | null
  created_at: string
}

function fallbackTitle(type: string) {
  const base = type.split("\\").pop() ?? type
  return base.replace(/Notification$/, "")
}

export function NotificationsClient({
  notifications,
}: {
  notifications: NotificationRow[]
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const timezone = useTimezone()
  const unread = notifications.filter((n) => !n.read_at)

  async function markRead(id: string) {
    const res = await fetch(`/api/app/notifications/${id}/read`, { method: "POST" })
    if (res.ok) {
      notifyBell()
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("notifications_page.update_failed"))
    }
  }

  async function markAllRead() {
    const res = await fetch("/api/app/notifications/read-all", { method: "POST" })
    if (res.ok) {
      toast.success(t("notifications_page.marked_all_read"))
      notifyBell()
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("notifications_page.update_all_failed"))
    }
  }

  async function remove(id: string) {
    const res = await fetch(`/api/app/notifications/${id}`, { method: "DELETE" })
    if (res.ok) {
      notifyBell()
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("notifications_page.delete_failed"))
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={t("notifications.title")}
        description={
          unread.length > 0
            ? t("notifications_page.unread_count", { count: unread.length })
            : t("notifications_page.all_caught_up")
        }
      >
        <PushToggle />
        <Button variant="outline" asChild>
          <Link href="/app/settings/notifications">
            <Settings2 className="mr-2 h-4 w-4" /> {t("notifications_page.preferences")}
          </Link>
        </Button>
        {unread.length > 0 && (
          <Button variant="outline" onClick={markAllRead}>
            <CheckCheck className="mr-2 h-4 w-4" /> {t("notifications_page.mark_all_read")}
          </Button>
        )}
      </PageHeader>

      <PageOverview feature="notifications" />

      {notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={t("notifications.no_notifications")}
          description={t("notifications_page.no_notifications_desc")}
        />
      ) : (
        <div className="space-y-2">
          {notifications.map((n) => {
            // Topbar.jsx / ClientLayout.jsx title the row by `ui.notif_<type>` when known.
            const title = n.type.includes("\\")
              ? n.title || fallbackTitle(n.type) || t("ui.notif_default")
              : t(`ui.notif_${canonicalType(n.type)}`, {
                  defaultValue: n.title || fallbackTitle(n.type) || t("ui.notif_default"),
                })
            const body = (
              <div className="flex items-start gap-3">
                <div
                  className={cn(
                    "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                    n.read_at ? "bg-muted-foreground/30" : "bg-primary"
                  )}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{title}</p>
                  {n.message && (
                    <p className="text-muted-foreground mt-0.5 text-sm">{n.message}</p>
                  )}
                  <p className="text-muted-foreground mt-1 text-xs">
                    {formatInTz(n.created_at, timezone)}
                  </p>
                </div>
              </div>
            )

            return (
              <div
                key={n.id}
                className={cn(
                  "flex items-start gap-3 rounded-xl border p-4",
                  n.read_at ? "bg-card" : "bg-primary/5 border-primary/20"
                )}
              >
                <div className="min-w-0 flex-1">
                  {n.url ? (
                    <Link href={n.url} className="block" onClick={() => !n.read_at && markRead(n.id)}>
                      {body}
                    </Link>
                  ) : (
                    body
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {!n.read_at && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => markRead(n.id)}
                      title={t("notifications_page.mark_as_read")}
                    >
                      <Check className="h-4 w-4" />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:text-destructive h-8 w-8"
                    onClick={() => remove(n.id)}
                    title={t("common.delete")}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { prisma } from "@/lib/db"
import { describeNotification } from "@/lib/notification-types"
import {
  NotificationsClient,
  type NotificationRow,
} from "@/components/notifications/notifications-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("notifications.title") }
}

const NOTIFIABLE_TYPE = "App\\Models\\User"

export default async function NotificationsPage() {
  const user = await requireUserPage()

  const notifications = await prisma.notification.findMany({
    where: { notifiable_type: NOTIFIABLE_TYPE, notifiable_id: user.id },
    orderBy: { created_at: "desc" },
    take: 50,
  })

  const rows: NotificationRow[] = notifications.map((n) => {
    const data = (n.data as Record<string, unknown> | null) ?? {}
    // Titles/bodies cover both port-shaped (title/message) and Laravel-shaped
    // (type/snippet/name/…) rows.
    const copy = describeNotification(n.type.includes("\\") ? null : n.type, data)
    return {
      id: n.id,
      title: copy.title,
      message: copy.body || null,
      url: copy.url,
      type: n.type,
      read_at: n.read_at ? n.read_at.toISOString() : null,
      created_at: n.created_at.toISOString(),
    }
  })

  return <NotificationsClient notifications={rows} />
}

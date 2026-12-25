import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { prisma } from "@/lib/db"
import { NotificationPreferencesClient } from "@/components/settings/notification-preferences-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("settings.notifications_title") }
}

/** Settings → Notifications (mirrors Client/SettingsController@notifications). */
export default async function NotificationSettingsPage() {
  const user = await requireUserPage()

  const rows = await prisma.notificationPreference.findMany({
    where: { user_id: user.id },
    select: { event: true, channel: true, enabled: true },
  })
  const preferences: Record<string, Record<string, boolean>> = {}
  for (const row of rows) {
    ;(preferences[row.event] ??= {})[row.channel] = row.enabled
  }

  return <NotificationPreferencesClient preferences={preferences} />
}

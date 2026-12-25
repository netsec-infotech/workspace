import { prisma } from "@/lib/db"
import { handler, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { NOTIFIABLE_TYPE } from "@/lib/notifications"

/** GET /api/app/notifications/unread-count (mirrors NotificationController@unreadCount). */
export const GET = handler(async () => {
  const user = await requireUser()
  const count = await prisma.notification.count({
    where: { notifiable_type: NOTIFIABLE_TYPE, notifiable_id: user.id, read_at: null },
  })
  return ok({ count })
})

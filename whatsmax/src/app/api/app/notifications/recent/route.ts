import { prisma } from "@/lib/db"
import { handler, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { NOTIFIABLE_TYPE } from "@/lib/notifications"

/** GET /api/app/notifications/recent — the 10 latest rows for the topbar bell (mirrors NotificationController@recent). */
export const GET = handler(async () => {
  const user = await requireUser()
  const rows = await prisma.notification.findMany({
    where: { notifiable_type: NOTIFIABLE_TYPE, notifiable_id: user.id },
    orderBy: { created_at: "desc" },
    take: 10,
  })
  return ok(
    rows.map((n) => ({
      id: n.id,
      type: n.type,
      data: n.data,
      read_at: n.read_at ? n.read_at.toISOString() : null,
      created_at: n.created_at.toISOString(),
    }))
  )
})

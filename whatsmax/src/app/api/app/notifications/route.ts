import { prisma } from "@/lib/db"
import { handler, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"

const NOTIFIABLE_TYPE = "App\\Models\\User"

export const GET = handler(async () => {
  const user = await requireUser()
  const notifications = await prisma.notification.findMany({
    where: { notifiable_type: NOTIFIABLE_TYPE, notifiable_id: user.id },
    orderBy: { created_at: "desc" },
    take: 50,
  })
  return ok(notifications)
})

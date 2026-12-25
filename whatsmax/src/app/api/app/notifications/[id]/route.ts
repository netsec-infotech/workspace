import { prisma } from "@/lib/db"
import { handler, noContent, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"

type Ctx = { params: Promise<{ id: string }> }

const NOTIFIABLE_TYPE = "App\\Models\\User"

export const DELETE = handler(async (_req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const { id } = await ctx.params

  const notification = await prisma.notification.findFirst({
    where: { id, notifiable_type: NOTIFIABLE_TYPE, notifiable_id: user.id },
  })
  if (!notification) throw notFound("Notification not found.")

  await prisma.notification.delete({ where: { id: notification.id } })
  return noContent()
})

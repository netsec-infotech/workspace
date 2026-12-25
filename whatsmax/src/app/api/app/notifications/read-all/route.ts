import { prisma } from "@/lib/db"
import { handler, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"

const NOTIFIABLE_TYPE = "App\\Models\\User"

export const POST = handler(async () => {
  const user = await requireUser()
  guardDemo()

  const result = await prisma.notification.updateMany({
    where: {
      notifiable_type: NOTIFIABLE_TYPE,
      notifiable_id: user.id,
      read_at: null,
    },
    data: { read_at: new Date() },
  })
  return ok({ updated: result.count })
})

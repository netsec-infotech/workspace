import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"

/**
 * POST /api/app/push/unsubscribe — drop a browser PushSubscription.
 * Port of Client\WebPushController@unsubscribe.
 */

const schema = z.object({ endpoint: z.string().min(1) })

export const POST = handler(async (req) => {
  const user = await requireUser()
  const { endpoint } = await parseBody(req, schema)

  await prisma.pushSubscription.deleteMany({ where: { user_id: user.id, endpoint } })

  return ok({ ok: true })
})

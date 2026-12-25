import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"

/**
 * POST /api/app/push/subscribe — register a browser PushSubscription.
 * Port of Client\WebPushController@subscribe.
 *
 * Keyed on (user, endpoint) so re-subscribing the same browser refreshes its
 * keys instead of accumulating dead rows.
 */

const schema = z.object({
  endpoint: z.string().url(),
  p256dh: z.string().min(1),
  auth: z.string().min(1),
  // Laravel validates `max:512`, but the column is a VarChar(255); a longer
  // user agent would abort the insert under MySQL strict mode, so it is
  // truncated rather than rejected — the UA is diagnostic only.
  ua: z
    .string()
    .max(512)
    .optional()
    .nullable()
    .transform((value) => (value ? value.slice(0, 255) : null)),
})

export const POST = handler(async (req) => {
  const user = await requireUser()
  const data = await parseBody(req, schema)

  // endpoint is TEXT, so it cannot carry a unique index — find-then-write.
  const existing = await prisma.pushSubscription.findFirst({
    where: { user_id: user.id, endpoint: data.endpoint },
    select: { id: true },
  })

  if (existing) {
    await prisma.pushSubscription.update({
      where: { id: existing.id },
      data: { p256dh_key: data.p256dh, auth_key: data.auth, ua: data.ua },
    })
  } else {
    await prisma.pushSubscription.create({
      data: {
        user_id: user.id,
        endpoint: data.endpoint,
        p256dh_key: data.p256dh,
        auth_key: data.auth,
        ua: data.ua,
      },
    })
  }

  return ok({ ok: true })
})

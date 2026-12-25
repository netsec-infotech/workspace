import { prisma } from "@/lib/db"
import { handler, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"

/**
 * GET /api/app/push/vapid-key — the public VAPID key the browser needs to call
 * `PushManager.subscribe()`.
 *
 * Laravel ships it to the frontend as a build-time `VITE_VAPID_PUBLIC_KEY`; here
 * it is admin-configurable at runtime (SystemSetting `webpush.vapid_public_key`,
 * env fallback), so it is served instead. The private key is never exposed.
 */
export const GET = handler(async () => {
  await requireUser()

  const row = await prisma.systemSetting.findUnique({
    where: { key: "webpush.vapid_public_key" },
  })
  const publicKey = row?.value || process.env.VAPID_PUBLIC_KEY || ""

  return ok({ publicKey, enabled: publicKey !== "" })
})

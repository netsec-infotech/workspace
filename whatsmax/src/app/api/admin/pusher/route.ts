import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { encrypt } from "@/lib/crypto"
import { MASK, isMasked } from "@/components/admin/config/gateways"
import { resetPusherCache } from "@/lib/pusher"

/**
 * Realtime (Pusher) config stored as SystemSetting rows in group "pusher".
 * The app secret is stored encrypted (is_secret) and never returned to the
 * client — only a masked placeholder + a configured/status flag.
 */

const KEYS = ["pusher_app_id", "pusher_app_key", "pusher_app_secret", "pusher_app_cluster"] as const
const SECRET_KEYS = new Set<string>(["pusher_app_secret"])

const updateSchema = z.object({
  pusher_app_id: z.string().trim().max(64).optional(),
  pusher_app_key: z.string().trim().max(128).optional(),
  pusher_app_secret: z.string().trim().max(255).optional(),
  pusher_app_cluster: z.string().trim().max(32).optional(),
  pusher_enabled: z.boolean().optional(),
})

async function getMap() {
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: [...KEYS, "pusher_enabled"] } },
  })
  return new Map(rows.map((r) => [r.key, r]))
}

/** GET /api/admin/pusher — current realtime config (secret masked) + status. */
export const GET = handler(async () => {
  await requirePermission("manage_settings")
  const map = await getMap()

  const settings: Record<string, string> = {}
  for (const key of KEYS) {
    const row = map.get(key)
    settings[key] = SECRET_KEYS.has(key) ? (row?.value ? MASK : "") : (row?.value ?? "")
  }

  const enabled = map.get("pusher_enabled")?.value === "true"
  const configured =
    !!map.get("pusher_app_key")?.value &&
    !!map.get("pusher_app_secret")?.value &&
    !!map.get("pusher_app_id")?.value

  return ok({ settings, enabled, configured })
})

/** PUT /api/admin/pusher — save realtime config (encrypts the secret). */
export const PUT = handler(async (req) => {
  await requirePermission("manage_settings")
  guardDemo()
  const body = await parseBody(req, updateSchema)

  async function set(key: string, value: string, isSecret: boolean) {
    await prisma.systemSetting.upsert({
      where: { key },
      create: { key, value, is_secret: isSecret, group: "pusher" },
      update: { value, is_secret: isSecret, group: "pusher" },
    })
  }

  for (const key of KEYS) {
    const incoming = body[key]
    if (incoming === undefined) continue
    const isSecret = SECRET_KEYS.has(key)
    // Preserve the stored secret when the masked placeholder is echoed back.
    if (isSecret && isMasked(incoming)) continue
    const stored = isSecret && incoming ? encrypt(incoming) : incoming
    await set(key, stored, isSecret)
  }

  if (body.pusher_enabled !== undefined) {
    await set("pusher_enabled", body.pusher_enabled ? "true" : "false", false)
  }

  // Broadcasts resolve credentials through a short-lived cache.
  resetPusherCache()

  const after = await getMap()
  const configured =
    !!after.get("pusher_app_key")?.value &&
    !!after.get("pusher_app_secret")?.value &&
    !!after.get("pusher_app_id")?.value

  return ok({ configured, enabled: body.pusher_enabled ?? after.get("pusher_enabled")?.value === "true" })
})

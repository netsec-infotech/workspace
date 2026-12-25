import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { MASK, isMasked } from "@/components/admin/config/gateways"
import { encrypt, decrypt } from "@/lib/crypto"
import { resetBrandingCache } from "@/lib/branding"

/**
 * Global SystemSetting editor. Settings are simple key/value rows grouped by a
 * `group` column. Secret values (is_secret) are masked on read and skipped on
 * save when the masked placeholder is sent back unchanged.
 */

const settingSchema = z.object({
  key: z.string().trim().min(1).max(128),
  value: z.string().nullable().optional(),
  is_secret: z.boolean().optional(),
  group: z.string().max(64).nullable().optional(),
})
const updateSchema = z.object({ settings: z.array(settingSchema).min(1) })

/** GET /api/admin/settings — all settings (secrets masked), plus group list. */
export const GET = handler(async () => {
  await requirePermission("view_settings")
  const rows = await prisma.systemSetting.findMany({
    orderBy: [{ group: "asc" }, { key: "asc" }],
  })
  const settings = rows.map((s) => ({
    id: s.id,
    key: s.key,
    value: s.is_secret ? (s.value ? MASK : "") : (s.value ?? ""),
    is_secret: s.is_secret,
    group: s.group ?? "general",
  }))
  const groups = [...new Set(settings.map((s) => s.group))].sort()
  return ok({ settings, groups })
})

/**
 * Secrets that another module reads back verbatim. Everything else marked
 * `is_secret` is encrypted at rest, as Laravel's SystemSetting mutator does.
 */
const PLAINTEXT_SECRET_KEYS = new Set(["webpush.vapid_private_key"])

/** Best-effort decrypt: rows written before encryption was introduced are plaintext. */
function reveal(value: string): string {
  try {
    return decrypt(value)
  } catch {
    return value
  }
}

/**
 * PUT /api/admin/settings — upsert each setting by key
 * (SystemSettingsController@update).
 *
 * A null, empty or masked value keeps what is stored, exactly like Laravel, and
 * `is_secret` values are encrypted — the generic editor used to write them in
 * plaintext, which `decrypt()` in e.g. src/lib/pusher.ts then choked on.
 */
export const PUT = handler(async (req) => {
  await requirePermission("manage_settings")
  guardDemo()
  const { settings } = await parseBody(req, updateSchema)

  for (const s of settings) {
    const existing = await prisma.systemSetting.findUnique({ where: { key: s.key } })
    const isSecret = s.is_secret ?? existing?.is_secret ?? false
    const group = s.group === undefined ? (existing?.group ?? null) : s.group
    const encrypts = isSecret && !PLAINTEXT_SECRET_KEYS.has(s.key)
    const wasEncrypted = Boolean(existing?.is_secret) && !PLAINTEXT_SECRET_KEYS.has(s.key)

    let value = existing?.value ?? null
    const incoming = s.value
    if (incoming !== undefined && incoming !== null && incoming !== "" && !(isSecret && isMasked(incoming))) {
      value = encrypts ? encrypt(incoming) : incoming
    } else if (value && encrypts !== wasEncrypted) {
      // The secret flag flipped without a new value: re-store what is there in
      // the form its readers now expect.
      value = encrypts ? encrypt(value) : reveal(value)
    }

    await prisma.systemSetting.upsert({
      where: { key: s.key },
      create: { key: s.key, value, is_secret: isSecret, group },
      update: { value, is_secret: isSecret, group },
    })
  }

  // Branding keys are editable here too (docs_url, a hand-added app_name, …).
  resetBrandingCache()
  return ok({ saved: settings.length })
})

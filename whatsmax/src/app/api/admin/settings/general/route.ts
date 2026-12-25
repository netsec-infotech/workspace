import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { BRAND_FONTS, HEX_RE, isBrandFont } from "@/lib/brand-palette"
import { getBranding, resetBrandingCache } from "@/lib/branding"

/**
 * General tab of Admin → Settings — mirrors SystemSettingsController@index
 * (general part) and @updateGeneral. Stored under Laravel's flat keys
 * (`app_name`, `primary_color`, …) in group "general"; src/lib/branding.ts is
 * what applies them to the running app.
 */

const GENERAL_KEYS = [
  "app_name",
  "app_tagline",
  "support_email",
  "primary_color",
  "secondary_color",
  "font_family",
] as const

const blankToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v)

const generalSchema = z.object({
  app_name: z.preprocess(blankToNull, z.string().trim().max(128).nullable().optional()),
  app_tagline: z.preprocess(blankToNull, z.string().trim().max(255).nullable().optional()),
  support_email: z.preprocess(blankToNull, z.string().trim().email().max(255).nullable().optional()),
  primary_color: z.preprocess(
    blankToNull,
    z.string().regex(HEX_RE, "The primary color must be a #rrggbb hex value.").nullable().optional()
  ),
  secondary_color: z.preprocess(
    blankToNull,
    z.string().regex(HEX_RE, "The secondary color must be a #rrggbb hex value.").nullable().optional()
  ),
  // Whitelist: the slug reaches a fonts.bunny.net URL and the mapped family name
  // reaches a CSS declaration in the root layout.
  font_family: z.preprocess(
    blankToNull,
    z
      .string()
      .refine(isBrandFont, "The selected font family is invalid.")
      .nullable()
      .optional()
  ),
})

/** GET /api/admin/settings/general — stored values plus the effective branding. */
export const GET = handler(async () => {
  await requirePermission("view_settings")
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: [...GENERAL_KEYS] } },
    select: { key: true, value: true },
  })
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value ?? ""]))
  const general: Record<string, string> = {}
  for (const key of GENERAL_KEYS) general[key] = stored[key] ?? ""

  const branding = await getBranding()
  return ok({
    general,
    logo_url: branding.logoUrl,
    favicon_url: branding.faviconUrl,
    fonts: BRAND_FONTS,
  })
})

/** PUT /api/admin/settings/general */
export const PUT = handler(async (req) => {
  await requirePermission("manage_settings")
  guardDemo()
  const data = await parseBody(req, generalSchema)

  // Like Laravel's `foreach ($validated …)`: only the keys that were sent are
  // written; a blank value clears the setting so the env/build default returns.
  const entries = GENERAL_KEYS.filter((key) => key in data).map(
    (key) => [key, data[key] ?? null] as const
  )
  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.systemSetting.upsert({
        where: { key },
        create: { key, value, is_secret: false, group: "general" },
        update: { value, is_secret: false, group: "general" },
      })
    )
  )

  resetBrandingCache()
  return ok({ message: "General settings saved.", saved: entries.length })
})

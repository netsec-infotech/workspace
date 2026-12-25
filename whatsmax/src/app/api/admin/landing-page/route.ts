import { z } from "zod"
import { handler, parseBody, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { LANDING_DEFAULTS } from "@/modules/marketing/landing-settings"
import { readLandingSettings, saveLandingSettings } from "@/modules/marketing/landing-service"

/**
 * Site content (marketing pages) — mirrors LandingPageController@index/@update.
 *
 * One `system_settings` row per `landing.*` key, exactly as Laravel stores them,
 * so the public pages, this editor and an imported Laravel database all agree.
 */

const updateSchema = z.object({
  // `settings.*` => nullable|string|max:5000
  settings: z.record(z.string().max(128), z.string().max(5000).nullable()),
})

/** GET /api/admin/landing-page — every key (stored → legacy blob → default), tokens unresolved. */
export const GET = handler(async () => {
  await requirePermission("view_settings")
  return ok({ settings: await readLandingSettings(), defaults: LANDING_DEFAULTS })
})

/** PUT /api/admin/landing-page — save the map; keys outside `landing.*` are ignored. */
export const PUT = handler(async (req) => {
  await requirePermission("manage_settings")
  guardDemo()
  const { settings } = await parseBody(req, updateSchema)
  const landingOnly = Object.fromEntries(
    Object.entries(settings).filter(([key]) => key.startsWith("landing."))
  )
  const saved = await saveLandingSettings(landingOnly)
  return ok({ message: "Site content saved.", saved })
})

import { z } from "zod"
import { handler, parseQuery } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { unflatten } from "@/i18n/dictionary"
import { getFlatDictionary } from "@/i18n/store"

/**
 * GET /api/admin/translations/export?locale=xx&format=nested|flat — download
 * the effective dictionary (shipped bundle + admin overrides) as JSON, in the
 * same nested shape as src/i18n/locales/*.json so it can be re-imported or
 * committed as a shipped bundle.
 */
const querySchema = z.object({
  locale: z.string().trim().min(2).max(10),
  format: z.enum(["nested", "flat"]).default("nested"),
})

export const GET = handler(async (req) => {
  await requirePermission("view_languages")
  const q = parseQuery(req, querySchema)
  const code = q.locale.toLowerCase().replace(/[^a-z0-9_-]/g, "")

  const flat = await getFlatDictionary(code)
  const body = JSON.stringify(q.format === "flat" ? flat : unflatten(flat), null, 4)

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${code}.json"`,
      "Cache-Control": "no-store",
    },
  })
})

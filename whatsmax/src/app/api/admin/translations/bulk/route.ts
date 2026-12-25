import { z } from "zod"
import { handler, parseBody, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { getFlatDictionary, putFlatDictionary } from "../_service"

/**
 * POST /api/admin/translations/bulk — save many translations for one locale.
 * Port of TranslationController::bulkUpdate.
 */
const schema = z.object({
  locale: z.string().trim().min(2).max(10),
  translations: z
    .array(
      z.object({
        flat_key: z.string().trim().min(1).max(255),
        value: z.string().nullable().optional(),
      })
    )
    .min(1),
})

export const POST = handler(async (req) => {
  await requirePermission("manage_languages")
  guardDemo()

  const body = await parseBody(req, schema)
  const flat = await getFlatDictionary(body.locale)
  for (const row of body.translations) {
    flat[row.flat_key] = row.value ?? ""
  }
  await putFlatDictionary(body.locale, flat)

  return ok({
    message: `${body.translations.length} translations saved.`,
    saved: body.translations.length,
  })
})

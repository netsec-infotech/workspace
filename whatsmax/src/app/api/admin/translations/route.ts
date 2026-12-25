import { z } from "zod"
import { handler, parseBody, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { getFlatDictionary, putFlatDictionary } from "./_service"

/**
 * POST /api/admin/translations — save a single translation string.
 * Port of TranslationController::update.
 */
const schema = z.object({
  locale: z.string().trim().min(2).max(10),
  flat_key: z.string().trim().min(1).max(255),
  value: z.string().nullable().optional(),
})

export const POST = handler(async (req) => {
  await requirePermission("manage_languages")
  guardDemo()

  const body = await parseBody(req, schema)
  const flat = await getFlatDictionary(body.locale)
  flat[body.flat_key] = body.value ?? ""
  await putFlatDictionary(body.locale, flat)

  return ok({ message: "Translation saved.", flat_key: body.flat_key, value: flat[body.flat_key] })
})

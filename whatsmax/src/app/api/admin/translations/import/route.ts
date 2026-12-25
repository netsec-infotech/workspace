import { z } from "zod"
import { handler, parseBody, ok, fail } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { flatten, isPlainObject } from "@/i18n/dictionary"
import { getFlatDictionary, putFlatDictionary } from "@/i18n/store"
import { findLocale } from "@/i18n/registry"

/**
 * POST /api/admin/translations/import — merge an uploaded JSON dictionary
 * (nested like src/i18n/locales/*.json, or flat "group.key" => value) into a
 * locale. Existing keys are overwritten, others kept; `replace: true` blanks
 * every key absent from the upload so it falls back to English.
 */
const schema = z.object({
  locale: z.string().trim().min(2).max(10),
  translations: z.record(z.string(), z.unknown()),
  replace: z.boolean().default(false),
})

export const POST = handler(async (req) => {
  await requirePermission("manage_languages")
  guardDemo()

  const body = await parseBody(req, schema)
  const code = body.locale.toLowerCase()
  if (!(await findLocale(code))) return fail("Unknown locale.", 422)
  if (!isPlainObject(body.translations)) return fail("The file must contain a JSON object.", 422)

  const incoming = flatten(body.translations)
  const keys = Object.keys(incoming)
  if (keys.length === 0) return fail("No translation strings found in the file.", 422)

  const current = await getFlatDictionary(code)
  const next = { ...current }
  if (body.replace) for (const key of Object.keys(next)) if (!(key in incoming)) next[key] = ""
  Object.assign(next, incoming)

  const changed = await putFlatDictionary(code, next)
  return ok({
    message: `Imported ${keys.length} strings for ${code} (${changed} changed).`,
    imported: keys.length,
    changed,
  })
})

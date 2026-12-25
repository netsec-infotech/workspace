import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { getFlatDictionary, putFlatDictionary } from "../_service"
import { systemTranslator, translateString } from "../_translate"

/**
 * POST /api/admin/translations/auto — machine-translate every missing/untranslated
 * entry for a target locale from the English source, via the system LLM provider.
 * Port of TranslationController::autoTranslateMissing.
 */
const schema = z.object({
  locale: z.string().trim().min(2).max(10),
})

export const POST = handler(async (req) => {
  await requirePermission("manage_languages")
  guardDemo()

  const body = await parseBody(req, schema)
  const targetCode = body.locale.toLowerCase()

  const exists = await prisma.locale.findUnique({ where: { code: targetCode } })
  if (!exists) return fail("Unknown locale.", 422)

  if (targetCode === "en") {
    return ok({ message: "English is the source; no auto-translate needed.", updated: 0 })
  }

  const provider = await systemTranslator()

  const enFlat = await getFlatDictionary("en")
  const targetFlat = await getFlatDictionary(targetCode)
  let updated = 0

  for (const [key, enVal] of Object.entries(enFlat)) {
    const current = targetFlat[key] ?? ""
    // Missing = empty OR still identical to the English source.
    if (current !== "" && current !== enVal) continue

    if (provider) {
      const translated = await translateString(provider, enVal, "en", targetCode)
      if (translated !== null) {
        targetFlat[key] = translated
        updated++
        continue
      }
    }
    // No provider or translation failed → fall back to the English source.
    targetFlat[key] = enVal
  }

  await putFlatDictionary(targetCode, targetFlat)

  if (!provider) {
    return ok({
      message:
        "No translation provider configured. Missing entries were filled with the English source. " +
        "Configure an AI provider under Admin › Integrations to enable machine translation.",
      updated: 0,
    })
  }

  return ok({ message: `Auto-translated ${updated} missing entries for ${targetCode}.`, updated })
})

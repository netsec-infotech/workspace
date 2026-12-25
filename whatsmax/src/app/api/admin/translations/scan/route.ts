import { z } from "zod"
import { handler, parseBody, parseQuery, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { discoverKeyUsages, keyToDefaultEnglish } from "@/i18n/scanner"
import { isMissingTranslation } from "@/i18n/dictionary"
import { getFlatDictionary, putFlatDictionary } from "@/i18n/store"
import { getLocaleRegistry } from "@/i18n/registry"

/**
 * Translation key report — TranslationKeyScanner + I18nScanCommand.
 *
 * GET  ?locale=xx        scan src/** for literal t("…") keys and report the
 *                        ones missing from English and untranslated in `locale`.
 * POST { locale?, sync } add the missing keys: English gets a humanised
 *                        default, other locales the English text
 *                        (`npm run i18n:scan -- --sync`).
 *
 * Scanning reads the source tree, so on a deployment without `src/` the report
 * simply shows zero files.
 */
const querySchema = z.object({ locale: z.string().trim().min(2).max(10).optional() })
const bodySchema = z.object({
  locale: z.string().trim().min(2).max(10).optional(),
  sync: z.boolean().default(true),
})

async function report(locale?: string) {
  const { files, usages } = await discoverKeyUsages()
  const enFlat = await getFlatDictionary("en")

  const byKey = new Map<string, { file: string; line: number }[]>()
  for (const u of usages) {
    const list = byKey.get(u.key) ?? []
    if (list.length < 5) list.push({ file: u.file, line: u.line })
    byKey.set(u.key, list)
  }
  const keys = [...byKey.keys()].sort()
  const missingInEnglish = keys
    .filter((k) => !(k in enFlat))
    .map((key) => ({ key, usages: byKey.get(key) ?? [] }))

  let untranslated: string[] = []
  const code = locale?.toLowerCase()
  if (code && code !== "en") {
    const localeFlat = await getFlatDictionary(code)
    untranslated = keys.filter(
      (k) => k in enFlat && isMissingTranslation(code, localeFlat[k] ?? "", enFlat[k])
    )
  }

  return {
    files_scanned: files,
    keys_in_source: keys.length,
    keys_in_english: Object.keys(enFlat).length,
    missing_in_english: missingInEnglish,
    untranslated,
    locale: code ?? null,
  }
}

export const GET = handler(async (req) => {
  await requirePermission("view_languages")
  const q = parseQuery(req, querySchema)
  return ok(await report(q.locale))
})

export const POST = handler(async (req) => {
  await requirePermission("manage_languages")
  guardDemo()
  const body = await parseBody(req, bodySchema)

  const before = await report(body.locale)
  if (!body.sync) return ok(before)

  const enFlat = await getFlatDictionary("en")
  let addedEnglish = 0
  for (const { key } of before.missing_in_english) {
    if (!(key in enFlat)) {
      enFlat[key] = keyToDefaultEnglish(key)
      addedEnglish++
    }
  }
  if (addedEnglish > 0) await putFlatDictionary("en", enFlat)

  // Backfill every other registered locale with the English text, as
  // I18nScanCommand --sync does for each locale file.
  const registry = await getLocaleRegistry()
  const targets = body.locale
    ? [body.locale.toLowerCase()]
    : registry.all.map((l) => l.code).filter((c) => c !== "en")
  let addedLocale = 0
  for (const code of targets) {
    if (code === "en") continue
    const flat = await getFlatDictionary(code)
    let dirty = false
    for (const key of Object.keys(enFlat)) {
      if ((flat[key] ?? "") === "") {
        flat[key] = enFlat[key]
        dirty = true
        addedLocale++
      }
    }
    if (dirty) await putFlatDictionary(code, flat)
  }

  return ok({
    ...(await report(body.locale)),
    message: `Added ${addedEnglish} English keys and backfilled ${addedLocale} entries across ${targets.length} locale(s).`,
    added_english: addedEnglish,
    added_locale: addedLocale,
  })
})

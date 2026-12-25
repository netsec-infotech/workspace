import "server-only"
import { groupsOf, isMissingTranslation } from "@/i18n/dictionary"
import { getFlatDictionary, allKeys } from "@/i18n/store"

/**
 * Port of app/Services/I18n/I18nFileService.php for the admin editor routes.
 *
 * Storage lives in src/i18n/store.ts: the shipped JSON bundle is read-only and
 * every admin edit is a `translations` row layered on top, so the change is
 * live on the next request without a rebuild. English (en) is the source of
 * truth for the key list.
 */
export { flatten, unflatten } from "@/i18n/dictionary"
export { getFlatDictionary, putFlatDictionary, allKeys } from "@/i18n/store"

/** Top-level group names from the English dictionary. */
export async function groups(): Promise<string[]> {
  return groupsOf(await getFlatDictionary("en"))
}

export interface TranslationRow {
  flat_key: string
  group: string
  key: string
  value: string
  en_value: string
}

export interface DictionaryQuery {
  group?: string
  search?: string
  missingOnly?: boolean
}

/**
 * Port of LocaleController::index translation building — the flat-dictionary
 * editor payload for one locale, with group/search/missing filters applied.
 */
export async function buildTranslations(
  code: string,
  q: DictionaryQuery = {}
): Promise<TranslationRow[]> {
  const enFlat = await getFlatDictionary("en")
  const localeFlat = code === "en" ? enFlat : await getFlatDictionary(code)

  let keys = Object.keys(enFlat)
  if (keys.length === 0) keys = Object.keys(localeFlat)

  const group = q.group ?? ""
  const search = (q.search ?? "").toLowerCase()
  const rows: TranslationRow[] = []

  for (const flatKey of keys) {
    const enVal = enFlat[flatKey] ?? ""
    const val = localeFlat[flatKey] ?? ""

    if (group !== "" && !flatKey.startsWith(`${group}.`)) continue
    if (
      search !== "" &&
      !flatKey.toLowerCase().includes(search) &&
      !val.toLowerCase().includes(search) &&
      !enVal.toLowerCase().includes(search)
    ) {
      continue
    }
    if (q.missingOnly && !isMissingTranslation(code, val, enVal)) continue

    const parts = flatKey.split(".")
    rows.push({
      flat_key: flatKey,
      group: parts.length > 1 ? parts[0] : "app",
      key: parts.length > 1 ? parts.slice(1).join(".") : flatKey,
      value: val,
      en_value: enVal,
    })
  }

  rows.sort((a, b) => a.flat_key.localeCompare(b.flat_key))
  return rows
}

/** Count of keys still missing per locale (for the admin locales table). */
export async function missingCount(code: string): Promise<number> {
  const enFlat = await getFlatDictionary("en")
  if (code === "en") return 0
  const localeFlat = await getFlatDictionary(code)
  let n = 0
  for (const [key, enVal] of Object.entries(enFlat)) {
    if (isMissingTranslation(code, localeFlat[key] ?? "", enVal)) n++
  }
  return n
}

export { allKeys as sourceKeys }

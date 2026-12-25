import { promises as fs } from "node:fs"
import path from "node:path"
import { discoverKeys as sharedDiscoverKeys } from "../src/i18n/scanner"

/**
 * Shared i18n helpers for the CLI scripts — a script-safe twin of
 * src/app/api/admin/translations/_service.ts (which is `server-only` and
 * cannot be imported outside Next) plus the port of TranslationKeyScanner.
 */

export const LOCALES_DIR = path.join(process.cwd(), "src", "i18n", "locales")
export const SRC_DIR = path.join(process.cwd(), "src")

export function localePath(code: string): string {
  return path.join(LOCALES_DIR, `${code.replace(/[^a-z0-9_-]/gi, "")}.json`)
}

function isAssoc(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v)
}

export function flatten(nested: Record<string, unknown>, prefix = "", out: Record<string, string> = {}) {
  for (const [k, v] of Object.entries(nested)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (isAssoc(v)) flatten(v, key, out)
    else if (typeof v === "string") out[key] = v
  }
  return out
}

export function unflatten(flat: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [flatKey, value] of Object.entries(flat)) {
    const parts = flatKey.split(".")
    let cursor = out
    for (let i = 0; i < parts.length - 1; i++) {
      const next = cursor[parts[i]]
      if (!isAssoc(next)) cursor[parts[i]] = {}
      cursor = cursor[parts[i]] as Record<string, unknown>
    }
    cursor[parts[parts.length - 1]] = value
  }
  return out
}

export async function getFlatDictionary(code: string): Promise<Record<string, string>> {
  try {
    const decoded = JSON.parse(await fs.readFile(localePath(code), "utf8"))
    return isAssoc(decoded) ? flatten(decoded) : {}
  } catch {
    return {}
  }
}

export async function putFlatDictionary(code: string, flat: Record<string, string>): Promise<void> {
  await fs.mkdir(LOCALES_DIR, { recursive: true })
  await fs.writeFile(localePath(code), JSON.stringify(unflatten(flat), null, 4), "utf8")
}

/**
 * Key discovery and key → default English live in src/i18n/scanner.ts (shared
 * with the admin "scan keys" report and the unit gate). The CLI keeps the
 * Laravel heuristics on so `i18n:scan` matches I18nScanCommand's output.
 */
export { keyToDefaultEnglish } from "../src/i18n/scanner"
export async function discoverKeys(): Promise<string[]> {
  return sharedDiscoverKeys({ root: SRC_DIR, heuristics: true })
}

/** LocaleSeeder rows — 15 languages, idempotent upsert by code. */
export const DEFAULT_LOCALES = [
  { code: "en", name: "English", native_name: "English", is_default: true, is_rtl: false, sort_order: 1 },
  { code: "bn", name: "Bangla", native_name: "বাংলা", is_default: false, is_rtl: false, sort_order: 2 },
  { code: "ar", name: "Arabic", native_name: "العربية", is_default: false, is_rtl: true, sort_order: 3 },
  { code: "hi", name: "Hindi", native_name: "हिन्दी", is_default: false, is_rtl: false, sort_order: 4 },
  { code: "fr", name: "French", native_name: "Français", is_default: false, is_rtl: false, sort_order: 5 },
  { code: "es", name: "Spanish", native_name: "Español", is_default: false, is_rtl: false, sort_order: 6 },
  { code: "pt", name: "Portuguese", native_name: "Português", is_default: false, is_rtl: false, sort_order: 7 },
  { code: "de", name: "German", native_name: "Deutsch", is_default: false, is_rtl: false, sort_order: 8 },
  { code: "zh", name: "Chinese", native_name: "中文", is_default: false, is_rtl: false, sort_order: 9 },
  { code: "ru", name: "Russian", native_name: "Русский", is_default: false, is_rtl: false, sort_order: 10 },
  { code: "ja", name: "Japanese", native_name: "日本語", is_default: false, is_rtl: false, sort_order: 11 },
  { code: "ko", name: "Korean", native_name: "한국어", is_default: false, is_rtl: false, sort_order: 12 },
  { code: "it", name: "Italian", native_name: "Italiano", is_default: false, is_rtl: false, sort_order: 13 },
  { code: "tr", name: "Turkish", native_name: "Türkçe", is_default: false, is_rtl: false, sort_order: 14 },
  { code: "id", name: "Indonesian", native_name: "Bahasa Indonesia", is_default: false, is_rtl: false, sort_order: 15 },
] as const

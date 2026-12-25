import "server-only"
import { cache } from "react"
import { prisma } from "@/lib/db"
import { i18nVersion, versionedMemo } from "./cache"
import { defaultLocale as shippedDefault, isShippedLocale, localeMeta, type LocaleInfo } from "./config"

/**
 * Runtime locale registry from the `locales` table — App\Models\Locale
 * (`enabled()`, `defaultCode()`, `forSwitcher()`) plus the defensive fallback in
 * SetLocale: if the table is unreachable or empty only English is enabled.
 */
export interface LocaleRegistry {
  /** Every row, default first then sort_order/code (admin screens). */
  all: LocaleInfo[]
  /** Enabled rows in switcher order (Locale::forSwitcher). */
  enabled: LocaleInfo[]
  /** Locale::defaultCode() coerced into the enabled set. */
  defaultLocale: string
}

const memo = versionedMemo<LocaleRegistry>()

function toInfo(row: {
  code: string
  name: string
  native_name: string | null
  flag: string | null
  enabled: boolean
  is_default: boolean
  is_rtl: boolean
  sort_order: number
}): LocaleInfo {
  const code = row.code.toLowerCase()
  return {
    code,
    name: row.name,
    native_name: row.native_name || row.name || code,
    flag: row.flag || (isShippedLocale(code) ? localeMeta[code].flag : null),
    enabled: row.enabled,
    is_default: row.is_default,
    is_rtl: row.is_rtl,
    sort_order: row.sort_order,
  }
}

function englishOnly(): LocaleRegistry {
  const en: LocaleInfo = {
    code: "en",
    name: localeMeta.en.name,
    native_name: localeMeta.en.native,
    flag: localeMeta.en.flag,
    enabled: true,
    is_default: true,
    is_rtl: false,
    sort_order: 0,
  }
  return { all: [en], enabled: [en], defaultLocale: "en" }
}

async function build(): Promise<LocaleRegistry> {
  let rows: LocaleInfo[]
  try {
    rows = (
      await prisma.locale.findMany({
        orderBy: [{ is_default: "desc" }, { sort_order: "asc" }, { code: "asc" }],
      })
    ).map(toInfo)
  } catch {
    return englishOnly()
  }
  const enabled = rows.filter((l) => l.enabled)
  if (enabled.length === 0) return englishOnly()
  const flagged = enabled.find((l) => l.is_default)?.code
  const defaultLocale =
    flagged ?? (enabled.some((l) => l.code === shippedDefault) ? shippedDefault : enabled[0].code)
  return { all: rows, enabled, defaultLocale }
}

/** Per-request memoised, process-cached on the i18n version stamp. */
export const getLocaleRegistry = cache(async (): Promise<LocaleRegistry> => {
  const version = await i18nVersion()
  return memo.get(version, "registry") ?? memo.set(version, "registry", await build())
})

export async function getEnabledLocales(): Promise<LocaleInfo[]> {
  return (await getLocaleRegistry()).enabled
}

export async function getDefaultLocale(): Promise<string> {
  return (await getLocaleRegistry()).defaultLocale
}

/** Registry row for a code (enabled or not), or null. */
export async function findLocale(code: string): Promise<LocaleInfo | null> {
  const wanted = code.toLowerCase()
  return (await getLocaleRegistry()).all.find((l) => l.code === wanted) ?? null
}

export async function isLocaleEnabled(code: string): Promise<boolean> {
  const wanted = code.toLowerCase()
  return (await getLocaleRegistry()).enabled.some((l) => l.code === wanted)
}

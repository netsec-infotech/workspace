/**
 * Shipped locale catalogue. The runtime registry (which languages are enabled,
 * which is the default, which are RTL) lives in the `locales` table and is read
 * through `src/i18n/registry.ts` — mirrors Laravel's `Locale` model +
 * `SetLocale` middleware. This file only describes the bundles that ship in
 * `src/i18n/locales/*.json`, so the admin can enable any of them and a fresh
 * install has sensible names/flags before the seeder runs.
 */
export const locales = [
  "en",
  "ar",
  "bn",
  "fr",
  "hi",
  "es",
  "pt",
  "de",
  "zh",
  "ru",
  "ja",
  "ko",
  "it",
  "tr",
  "id",
  "au",
  "cn",
] as const

/** Any locale code — DB-managed, so not restricted to the shipped tuple. */
export type Locale = string
export type ShippedLocale = (typeof locales)[number]

export const defaultLocale: Locale = "en"

/**
 * Static RTL fallback used only when the `locales` table is unreachable
 * (build, scripts). At runtime the `is_rtl` column wins.
 */
export const rtlLocales: readonly Locale[] = ["ar"]

export const localeMeta: Record<ShippedLocale, { name: string; native: string; flag: string }> = {
  en: { name: "English", native: "English", flag: "🇺🇸" },
  ar: { name: "Arabic", native: "العربية", flag: "🇸🇦" },
  bn: { name: "Bengali", native: "বাংলা", flag: "🇧🇩" },
  fr: { name: "French", native: "Français", flag: "🇫🇷" },
  hi: { name: "Hindi", native: "हिन्दी", flag: "🇮🇳" },
  es: { name: "Spanish", native: "Español", flag: "🇪🇸" },
  pt: { name: "Portuguese", native: "Português", flag: "🇵🇹" },
  de: { name: "German", native: "Deutsch", flag: "🇩🇪" },
  zh: { name: "Chinese", native: "中文", flag: "🇨🇳" },
  ru: { name: "Russian", native: "Русский", flag: "🇷🇺" },
  ja: { name: "Japanese", native: "日本語", flag: "🇯🇵" },
  ko: { name: "Korean", native: "한국어", flag: "🇰🇷" },
  it: { name: "Italian", native: "Italiano", flag: "🇮🇹" },
  tr: { name: "Turkish", native: "Türkçe", flag: "🇹🇷" },
  id: { name: "Indonesian", native: "Bahasa Indonesia", flag: "🇮🇩" },
  au: { name: "English (AU)", native: "English (AU)", flag: "🇦🇺" },
  cn: { name: "Chinese (Simplified)", native: "简体中文", flag: "🇨🇳" },
}

export function isShippedLocale(code: string): code is ShippedLocale {
  return (locales as readonly string[]).includes(code)
}

/** Static check — prefer `LocaleInfo.is_rtl` from the registry at runtime. */
export function isRtl(locale: string): boolean {
  return rtlLocales.includes(locale)
}

export function dirFor(locale: string, rtl?: boolean): "rtl" | "ltr" {
  return (rtl ?? isRtl(locale)) ? "rtl" : "ltr"
}

/** Shape shared by the registry, the switchers and the admin screens. */
export interface LocaleInfo {
  code: string
  name: string
  native_name: string
  flag: string | null
  enabled: boolean
  is_default: boolean
  is_rtl: boolean
  sort_order: number
}

/** The catalogue as registry rows — the fallback when the DB is unavailable. */
export function shippedLocaleInfos(): LocaleInfo[] {
  return locales.map((code, i) => ({
    code,
    name: localeMeta[code].name,
    native_name: localeMeta[code].native,
    flag: localeMeta[code].flag,
    enabled: true,
    is_default: code === defaultLocale,
    is_rtl: rtlLocales.includes(code),
    sort_order: i,
  }))
}

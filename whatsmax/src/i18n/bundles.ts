import "server-only"
import type { Messages } from "./dictionary"
import { isShippedLocale, type ShippedLocale } from "./config"

/**
 * The 17 bundles that ship in src/i18n/locales. Listed explicitly (rather than
 * a templated `import()`) so the bundler includes every file and a code that
 * has no file resolves to `null` — the runtime then falls back to English,
 * which is what I18nFileService::createLocaleFile(copyFromEn) gives a locale
 * added from the admin in Laravel.
 */
type Loader = () => Promise<{ default: Messages } | Messages>

const loaders: Record<ShippedLocale, Loader> = {
  en: () => import("./locales/en.json"),
  ar: () => import("./locales/ar.json"),
  bn: () => import("./locales/bn.json"),
  fr: () => import("./locales/fr.json"),
  hi: () => import("./locales/hi.json"),
  es: () => import("./locales/es.json"),
  pt: () => import("./locales/pt.json"),
  de: () => import("./locales/de.json"),
  zh: () => import("./locales/zh.json"),
  ru: () => import("./locales/ru.json"),
  ja: () => import("./locales/ja.json"),
  ko: () => import("./locales/ko.json"),
  it: () => import("./locales/it.json"),
  tr: () => import("./locales/tr.json"),
  id: () => import("./locales/id.json"),
  au: () => import("./locales/au.json"),
  cn: () => import("./locales/cn.json"),
}

const loaded = new Map<string, Messages>()

/** Nested shipped bundle for a code, or null when no file ships for it. */
export async function loadShippedBundle(code: string): Promise<Messages | null> {
  const key = code.toLowerCase()
  if (!isShippedLocale(key)) return null
  const hit = loaded.get(key)
  if (hit) return hit
  const mod = await loaders[key]()
  const messages = ((mod as { default?: Messages }).default ?? mod) as Messages
  loaded.set(key, messages)
  return messages
}

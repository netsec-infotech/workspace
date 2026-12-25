import "server-only"
import { cache } from "react"
import { loadShippedBundle } from "./bundles"
import { i18nVersion, versionedMemo } from "./cache"
import { applyOverrides, mergeWithFallback, type Messages } from "./dictionary"
import { getOverrides } from "./store"

export type { Messages } from "./dictionary"

const memo = versionedMemo<Messages>()

async function effectiveBundle(code: string): Promise<Messages> {
  const [shipped, overrides] = await Promise.all([loadShippedBundle(code), getOverrides(code)])
  return applyOverrides(shipped ?? {}, overrides)
}

/**
 * Server-side loader for a locale's runtime bundle — what the I18nProvider and
 * getT() consume. English-backfilled (see mergeWithFallback) and composed of
 * shipped JSON + `translations` overrides, so an edit in Admin → Translations
 * is visible on the next request without a rebuild. Cached per process on the
 * i18n version stamp and memoised per request.
 */
export const getMessages = cache(async (locale: string): Promise<Messages> => {
  const code = locale.toLowerCase()
  const version = await i18nVersion()
  const hit = memo.get(version, code)
  if (hit) return hit

  const en = await effectiveBundle("en")
  if (code === "en") return memo.set(version, code, en)

  const own = await effectiveBundle(code)
  return memo.set(version, code, mergeWithFallback(en, own))
})

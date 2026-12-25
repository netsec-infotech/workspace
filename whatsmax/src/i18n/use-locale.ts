"use client"

import { useCallback, useContext, useTransition } from "react"
import { useRouter } from "next/navigation"
import { LocaleContext, applyLocaleToDocument } from "./I18nProvider"

/**
 * Port of resources/js/hooks/useLocale.js: the active locale, its RTL flag,
 * the enabled locales for a switcher and `setLocale(code)`, which applies the
 * direction immediately, persists the choice (user preference or cookie via
 * PUT /api/app/locale — LocaleController@update) and refreshes the server tree
 * so the new dictionary arrives through the I18nProvider.
 */
export function useLocale() {
  const { locale, isRtl, locales } = useContext(LocaleContext)
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  const setLocale = useCallback(
    async (code: string) => {
      if (code === locale) return
      const target = locales.find((l) => l.code === code)
      applyLocaleToDocument(code, target?.is_rtl ?? false)
      // Cookie first so the refresh below already renders the new locale even
      // if the persist call is slow or rejected (guest, admin, network).
      document.cookie = `locale=${encodeURIComponent(code)}; path=/; max-age=31536000; samesite=lax`
      await fetch("/api/app/locale", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: code }),
      }).catch(() => {})
      startTransition(() => router.refresh())
    },
    [locale, locales, router]
  )

  return { locale, isRtl, locales, setLocale, pending }
}

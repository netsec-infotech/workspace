import { cache } from "react"
import { createInstance } from "i18next"
import { getLocale } from "@/i18n/get-locale"
import { getMessages } from "@/i18n/messages"

/**
 * Server-side translation helper for Server Components / Route Handlers.
 * Usage: const { t } = await getT(); t("nav.dashboard")
 *
 * The bundle is the merged runtime dictionary (shipped JSON + admin overrides,
 * English-backfilled) so a string edited in Admin → Translations shows on the
 * next request. One i18next instance per request via React's cache().
 */
export const getT = cache(async () => {
  const locale = await getLocale()
  const messages = await getMessages(locale)
  const instance = createInstance()
  await instance.init({
    lng: locale,
    fallbackLng: "en",
    resources: { [locale]: { translation: messages } },
    interpolation: { escapeValue: false },
    returnNull: false,
  })
  return { t: instance.getFixedT(locale, "translation"), locale, messages }
})

"use client"

import { createInstance, type i18n as I18n } from "i18next"
import { I18nextProvider, initReactI18next } from "react-i18next"
import { createContext, useEffect, useState } from "react"
import type { Messages } from "./dictionary"
import type { LocaleInfo } from "./config"

export interface LocaleContextValue {
  locale: string
  isRtl: boolean
  /** Enabled locales from the registry, switcher order. */
  locales: LocaleInfo[]
}

export const LocaleContext = createContext<LocaleContextValue>({
  locale: "en",
  isRtl: false,
  locales: [],
})

/** resources/js/i18n.js applyLocaleToDocument — dir/lang on <html>. */
export function applyLocaleToDocument(locale: string, isRtl: boolean, instance?: I18n) {
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("dir", isRtl ? "rtl" : "ltr")
    document.documentElement.setAttribute("lang", locale)
  }
  if (instance?.isInitialized && instance.language !== locale) {
    void instance.changeLanguage(locale)
  }
}

export function I18nProvider({
  locale,
  messages,
  locales = [],
  isRtl = false,
  children,
}: {
  locale: string
  messages: Messages
  locales?: LocaleInfo[]
  isRtl?: boolean
  children: React.ReactNode
}) {
  const [i18n] = useState(() => {
    const instance = createInstance()
    instance.use(initReactI18next).init({
      lng: locale,
      fallbackLng: "en",
      resources: { [locale]: { translation: messages } },
      interpolation: { escapeValue: false },
      react: { useSuspense: false },
      returnNull: false,
    })
    return instance
  })

  // Components/LocaleSync.jsx: when the server re-renders with another locale
  // (switcher → router.refresh) or a fresh dictionary (admin edit), seed the
  // bundle and switch the instance so hooks re-render without a full reload.
  useEffect(() => {
    i18n.addResourceBundle(locale, "translation", messages, true, true)
    applyLocaleToDocument(locale, isRtl, i18n)
    if (i18n.language === locale) i18n.emit("languageChanged", locale)
  }, [i18n, locale, messages, isRtl])

  return (
    <LocaleContext.Provider value={{ locale, isRtl, locales }}>
      <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
    </LocaleContext.Provider>
  )
}

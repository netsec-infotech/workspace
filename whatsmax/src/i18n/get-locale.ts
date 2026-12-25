import { cache } from "react"
import { cookies, headers } from "next/headers"
import { dirFor, type Locale, type LocaleInfo } from "./config"
import { resolveLocale } from "./resolve"
import { getLocaleRegistry } from "./registry"

export const LOCALE_COOKIE = "locale"

export interface LocaleContextInfo {
  locale: Locale
  isRtl: boolean
  dir: "rtl" | "ltr"
  /** Enabled locales in switcher order. */
  locales: LocaleInfo[]
  defaultLocale: string
}

/**
 * Resolve the active locale — port of App\Http\Middleware\SetLocale:
 *   users.locale → workspaces.default_locale (the user's active workspace)
 *   → the `locale` cookie (guests, admins, a user with no stored preference)
 *   → Accept-Language → the default locale from the `locales` table.
 * Every candidate is validated against the enabled locales; RTL comes from
 * the row's `is_rtl`. The switcher persists a signed-in user's choice
 * (LocaleController@update) so the stored preference and the cookie agree.
 */
export const getLocaleInfo = cache(async (): Promise<LocaleContextInfo> => {
  const registry = await getLocaleRegistry()
  const enabled = registry.enabled.map((l) => l.code)

  let userLocale: string | null = null
  let workspaceLocale: string | null = null
  try {
    // Lazy: keeps this module free of Prisma for callers without a session
    // (and avoids a hard dependency cycle at import time).
    const { getCurrentUser } = await import("@/lib/session")
    const user = await getCurrentUser()
    if (user) {
      userLocale = user.locale ?? null
      if (!userLocale && user.workspace_id) {
        const { prisma } = await import("@/lib/db")
        const workspace = await prisma.workspace.findUnique({
          where: { id: user.workspace_id },
          select: { default_locale: true },
        })
        workspaceLocale = workspace?.default_locale ?? null
      }
    }
  } catch {
    // No session context (build, install, unauthenticated) — fall through.
  }

  const store = await cookies()
  const acceptLanguage = (await headers()).get("accept-language")

  const locale = resolveLocale({
    user: userLocale,
    workspace: workspaceLocale,
    cookie: store.get(LOCALE_COOKIE)?.value,
    acceptLanguage,
    enabled,
    defaultLocale: registry.defaultLocale,
  })

  const row = registry.enabled.find((l) => l.code === locale)
  const isRtl = row?.is_rtl ?? false
  return {
    locale,
    isRtl,
    dir: dirFor(locale, isRtl),
    locales: registry.enabled,
    defaultLocale: registry.defaultLocale,
  }
})

export const getLocale = cache(async (): Promise<Locale> => (await getLocaleInfo()).locale)

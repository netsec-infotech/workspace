import { settingsVersion, invalidateSettingsCache } from "@/lib/settings-version"
import { env } from "@/lib/env"
import { brandFontCss, brandFontHref, brandThemeCss, isBrandFont, isValidHex } from "@/lib/brand-palette"

/**
 * Runtime branding — the port of BrandingServiceProvider (config override at
 * boot), HandleInertiaRequests::brandingShare() and the palette/font block in
 * resources/views/app.blade.php.
 *
 * Laravel rewrites `config('app.name')` once per request from a forever-cache
 * that SystemSetting::set() busts. There is no mutable config here, so every
 * consumer asks `getBranding()` instead of reading `env.appName`: the root
 * layout (title, icons, palette, font), the manifest, the share card, the app /
 * admin / auth / marketing shells, and the mailer.
 *
 * Values are read from `system_settings` under Laravel's keys and cached in
 * process memory for a short TTL; the settings routes call
 * `resetBrandingCache()` so a save shows up immediately in the web process,
 * while the worker and scheduler pick it up within the TTL. When the database
 * is unreachable (build, scripts) everything falls back to env.
 *
 * Prisma and the storage manager are imported lazily for the same reason as in
 * mailer.ts: this module is reachable from scripts that have no database.
 */

export interface Branding {
  appName: string
  tagline: string
  supportEmail: string
  docsUrl: string
  /** `#rrggbb`, or null when the admin never chose one (build palette stays). */
  primaryColor: string | null
  secondaryColor: string | null
  /** Whitelisted font slug (see BRAND_FONTS), or null for the build default. */
  fontFamily: string | null
  logoUrl: string | null
  faviconUrl: string | null
}

export const BRAND_TOKEN = ":brand"

/** Laravel keys, then the keys the first port wrote, so neither install loses its name. */
const KEYS = {
  appName: ["app_name", "app.name"],
  tagline: ["app_tagline", "app.tagline"],
  supportEmail: ["support_email", "app.support_email"],
  docsUrl: ["docs_url"],
  primaryColor: ["primary_color"],
  secondaryColor: ["secondary_color"],
  fontFamily: ["font_family"],
  logoPath: ["app_logo_path"],
  faviconPath: ["app_favicon_path"],
} as const

export const BRANDING_SETTING_KEYS: string[] = Object.values(KEYS).flat()

export const DEFAULT_TAGLINE = "Multi-channel messaging, automation & broadcasting platform."

export function envBranding(): Branding {
  return {
    appName: env.appName,
    tagline: process.env.SAAS_TAGLINE || DEFAULT_TAGLINE,
    supportEmail: process.env.SAAS_SUPPORT_EMAIL || env.mail.fromAddress,
    docsUrl: process.env.SAAS_DOCS_URL || "",
    primaryColor: isValidHex(process.env.SAAS_PRIMARY_COLOR) ? process.env.SAAS_PRIMARY_COLOR : null,
    secondaryColor: isValidHex(process.env.SAAS_SECONDARY_COLOR)
      ? process.env.SAAS_SECONDARY_COLOR
      : null,
    fontFamily: isBrandFont(process.env.SAAS_FONT_FAMILY) ? process.env.SAAS_FONT_FAMILY : null,
    logoUrl: null,
    faviconUrl: null,
  }
}

/** Pure merge of setting rows over the env fallback — exported for tests. */
export function brandingFromSettings(
  settings: Record<string, string | null | undefined>,
  fallback: Branding,
  urls: { logoUrl?: string | null; faviconUrl?: string | null } = {}
): Branding {
  const pick = (keys: readonly string[]): string | null => {
    for (const key of keys) {
      const value = settings[key]
      if (typeof value === "string" && value.trim() !== "") return value.trim()
    }
    return null
  }
  const primary = pick(KEYS.primaryColor)
  const secondary = pick(KEYS.secondaryColor)
  const font = pick(KEYS.fontFamily)

  return {
    appName: pick(KEYS.appName) ?? fallback.appName,
    tagline: pick(KEYS.tagline) ?? fallback.tagline,
    supportEmail: pick(KEYS.supportEmail) ?? fallback.supportEmail,
    docsUrl: pick(KEYS.docsUrl) ?? fallback.docsUrl,
    primaryColor: isValidHex(primary) ? primary : fallback.primaryColor,
    secondaryColor: isValidHex(secondary) ? secondary : fallback.secondaryColor,
    fontFamily: isBrandFont(font) ? font : fallback.fontFamily,
    logoUrl: urls.logoUrl ?? null,
    faviconUrl: urls.faviconUrl ?? null,
  }
}

const TTL_MS = 30_000
let cache: { value: Branding; at: number; version: string } | null = null
let inflight: Promise<Branding> | null = null

async function load(): Promise<Branding> {
  const fallback = envBranding()
  try {
    const { prisma } = await import("@/lib/db")
    const rows = await prisma.systemSetting.findMany({
      where: { key: { in: BRANDING_SETTING_KEYS } },
      select: { key: true, value: true },
    })
    const settings: Record<string, string | null> = {}
    for (const row of rows) settings[row.key] = row.value

    let logoUrl: string | null = null
    let faviconUrl: string | null = null
    const logoPath = settings["app_logo_path"]
    const faviconPath = settings["app_favicon_path"]
    if (logoPath || faviconPath) {
      const { publicUrl } = await import("@/lib/storage-manager")
      logoUrl = logoPath ? await publicUrl(logoPath).catch(() => null) : null
      faviconUrl = faviconPath ? await publicUrl(faviconPath).catch(() => null) : null
    }

    return brandingFromSettings(settings, fallback, { logoUrl, faviconUrl })
  } catch {
    // No database yet (first-run install, `next build`) — keep the env defaults.
    return fallback
  }
}

/**
 * The effective branding. Cheap to call: one query per TTL per process, and
 * keyed on the shared settings stamp so an admin save invalidates the copy held
 * by every other bundle and process (see `@/lib/settings-version`).
 */
export async function getBranding(): Promise<Branding> {
  const version = await settingsVersion()
  if (cache && cache.version === version && Date.now() - cache.at < TTL_MS) return cache.value
  if (!inflight) {
    inflight = load()
      .then((value) => {
        cache = { value, at: Date.now(), version }
        return value
      })
      .finally(() => {
        inflight = null
      })
  }
  return inflight
}

/** Convenience for the many call sites that only need the name. */
export async function getAppName(): Promise<string> {
  return (await getBranding()).appName
}

/**
 * Drop the cache so a settings save is visible on the next request — locally at
 * once, and everywhere else through the shared stamp.
 */
export function resetBrandingCache(): void {
  cache = null
  void invalidateSettingsCache()
}

/**
 * Resolve the `:brand` token in stored, admin-editable copy (App\Support\Brand).
 * Applied on read, never on write, so content follows a later rename.
 */
export function brandify(value: string | null | undefined, appName: string): string {
  return String(value ?? "").split(BRAND_TOKEN).join(appName)
}

/** Mail "From" display name: the brand, unless MAIL_FROM_NAME was set to something else. */
export function mailFromName(branding: Branding): string {
  const configured = env.mail.fromName
  // Mirrors the provider: only re-point the from-name when it was tracking APP_NAME.
  if (!configured || configured === env.appName || configured === "WhatsMax" || configured === "WhatsMe") return branding.appName
  return configured
}

/** `<head>` payload for the root layout: palette + font override and the font stylesheet. */
export function brandingHead(branding: Branding): { css: string; fontHref: string | null } {
  return {
    css:
      brandThemeCss({ primary: branding.primaryColor, secondary: branding.secondaryColor }) +
      brandFontCss(branding.fontFamily),
    fontHref: brandFontHref(branding.fontFamily),
  }
}

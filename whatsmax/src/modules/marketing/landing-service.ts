import { settingsVersion, invalidateSettingsCache } from "@/lib/settings-version"
import { prisma } from "@/lib/db"
import { brandify, getBranding } from "@/lib/branding"
import {
  LANDING_DEFAULTS,
  LANDING_ENABLED_KEY,
  LANDING_KEYS,
  LEGACY_LANDING_KEY,
  resolveLandingSettings,
  type LandingSettings,
} from "@/modules/marketing/landing-settings"

/**
 * Database side of the marketing-site settings — the port of
 * LandingPageController::index / update / getPublicSettings and the master
 * switch check in LandingController::landingDisabledRedirect.
 *
 * Rows are stored one per key under Laravel's `landing.*` names (group
 * "landing"), so an imported Laravel database renders unchanged. The legacy
 * `landing.content` JSON blob is still honoured for keys that have no row yet.
 */

const TTL_MS = 15_000
let cache: { value: LandingSettings; at: number; version: string } | null = null

/** Raw settings (tokens unresolved) for the admin editor. Never throws. */
export async function readLandingSettings(): Promise<LandingSettings> {
  try {
    const rows = await prisma.systemSetting.findMany({
      where: { key: { startsWith: "landing." } },
      select: { key: true, value: true },
    })
    const stored: Record<string, string | null> = {}
    let legacy: string | null = null
    for (const row of rows) {
      if (row.key === LEGACY_LANDING_KEY) legacy = row.value
      else stored[row.key] = row.value
    }
    return resolveLandingSettings(stored, legacy)
  } catch {
    // The public homepage reads this too: an unreachable database falls back to
    // the defaults instead of 500-ing the site.
    return { ...LANDING_DEFAULTS }
  }
}

/**
 * Cached settings, keyed on the shared settings stamp: Next bundles the admin
 * route and the public page separately, so a module-local cache alone would let
 * a saved change sit invisible behind the TTL (see `@/lib/settings-version`).
 */
async function cachedSettings(): Promise<LandingSettings> {
  const version = await settingsVersion()
  if (cache && cache.version === version && Date.now() - cache.at < TTL_MS) return cache.value
  const value = await readLandingSettings()
  cache = { value, at: Date.now(), version }
  return value
}

export function resetLandingCache(): void {
  cache = null
  void invalidateSettingsCache()
}

/** Persist a partial map. Keys outside the catalogue are ignored. */
export async function saveLandingSettings(values: Record<string, string | null>): Promise<number> {
  const entries = Object.entries(values).filter(([key]) => LANDING_KEYS.includes(key))
  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.systemSetting.upsert({
        where: { key },
        create: { key, value: value ?? "", is_secret: false, group: "landing" },
        update: { value: value ?? "", is_secret: false, group: "landing" },
      })
    )
  )
  resetLandingCache()
  return entries.length
}

/** Master switch — when off, every public marketing page redirects to /login. */
export async function isLandingEnabled(): Promise<boolean> {
  const settings = await cachedSettings()
  return (settings[LANDING_ENABLED_KEY] ?? "1") === "1"
}

/**
 * Every public setting with `:brand` resolved — getPublicSettings(). The master
 * toggle is left in (callers use isLandingEnabled()); it is harmless here.
 */
export async function getPublicLanding(): Promise<LandingSettings> {
  const [settings, branding] = await Promise.all([cachedSettings(), getBranding()])
  const out: LandingSettings = {}
  for (const key of LANDING_KEYS) out[key] = brandify(settings[key], branding.appName)
  return out
}

/**
 * Guard for the six marketing routes LandingController serves (home, pricing,
 * faq, use-cases, about, integrations): with the landing switched off they all
 * send the visitor to the sign-in page. Contact and CMS pages stay reachable,
 * as in Laravel — the terms and privacy links on the register form depend on it.
 */
export async function redirectIfLandingDisabled(): Promise<void> {
  if (await isLandingEnabled()) return
  const { redirect } = await import("next/navigation")
  redirect("/login")
}

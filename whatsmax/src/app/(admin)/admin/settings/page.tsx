import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import { MASK } from "@/components/admin/config/gateways"
import { BRAND_FONTS } from "@/lib/brand-palette"
import { envBranding, getBranding } from "@/lib/branding"
import {
  SettingsClient,
  type FirebaseSettings,
  type GeneralSettings,
  type SettingRow,
} from "@/components/admin/config/settings-client"

export const metadata = { title: "Settings" }

/** Keys with their own form on the General tab (SystemSettingsController@index). */
const GENERAL_KEYS = [
  "app_name",
  "app_tagline",
  "support_email",
  "primary_color",
  "secondary_color",
  "font_family",
]

const FIREBASE_KEYS = [
  "firebase_enabled",
  "firebase_api_key",
  "firebase_auth_domain",
  "firebase_project_id",
  "firebase_app_id",
]

/** The build palette (globals.css) — what the pickers open on before an admin chooses. */
const DEFAULT_PRIMARY = "#6decb9"
const DEFAULT_SECONDARY = "#11999e"

export default async function SettingsPage() {
  await requirePermissionPage("view_settings")

  const rows = await prisma.systemSetting.findMany({
    orderBy: [{ group: "asc" }, { key: "asc" }],
  })
  const byKey = new Map(rows.map((r) => [r.key, r.value ?? ""]))

  // Names saved by the first version of this port lived under `app.*`; show
  // them in the form so saving migrates them to Laravel's keys.
  const fallback = envBranding()
  const general: GeneralSettings = {
    app_name: byKey.get("app_name") || byKey.get("app.name") || "",
    app_tagline: byKey.get("app_tagline") || byKey.get("app.tagline") || "",
    support_email: byKey.get("support_email") || byKey.get("app.support_email") || "",
    // Fall back to the build defaults so the pickers open on the colours the UI
    // is actually rendering, rather than on an empty/black swatch.
    primary_color: byKey.get("primary_color") || fallback.primaryColor || DEFAULT_PRIMARY,
    secondary_color: byKey.get("secondary_color") || fallback.secondaryColor || DEFAULT_SECONDARY,
    font_family: byKey.get("font_family") || fallback.fontFamily || "",
  }

  const firebase: FirebaseSettings = {
    firebase_enabled: (byKey.get("firebase_enabled") ?? "false") === "true",
    firebase_api_key: byKey.get("firebase_api_key") ?? "",
    firebase_auth_domain: byKey.get("firebase_auth_domain") ?? "",
    firebase_project_id: byKey.get("firebase_project_id") ?? "",
    firebase_app_id: byKey.get("firebase_app_id") ?? "",
  }

  // Advanced = everything without a bespoke form. Laravel hides the general
  // keys and the asset paths; the landing builder and the Firebase tab own
  // theirs here as well, so one value never has two editors.
  const hidden = new Set([
    ...GENERAL_KEYS,
    ...FIREBASE_KEYS,
    "app_logo_path",
    "app_favicon_path",
    "app_logo_disk",
    "app_favicon_disk",
  ])
  const advanced: SettingRow[] = rows
    .filter((r) => !hidden.has(r.key) && !r.key.startsWith("landing."))
    .map((r) => ({
      key: r.key,
      value: r.is_secret ? (r.value ? MASK : "") : (r.value ?? ""),
      is_secret: r.is_secret,
      group: r.group ?? "",
    }))

  const branding = await getBranding()

  return (
    <SettingsClient
      general={general}
      fonts={BRAND_FONTS}
      firebase={firebase}
      advanced={advanced}
      branding={{ logoUrl: branding.logoUrl, faviconUrl: branding.faviconUrl }}
      appNameFallback={fallback.appName}
    />
  )
}

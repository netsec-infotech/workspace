import { prisma } from "@/lib/db"
import { decryptJson } from "@/lib/crypto"

/**
 * Single lookup point for system-level integration credentials — the Next.js
 * port of App\Modules\Integrations\Services\CredentialResolver.
 *
 * Drivers must not query `integration_configs` (or read process.env) themselves:
 * every consumer that rolled its own slug list drifted from what the admin
 * Integrations screen writes, leaving saved credentials unreachable.
 *
 * Canonical slugs are Laravel's IntegrationConfig::PROVIDERS. Rows saved by
 * earlier builds of this port under a shorter slug are still honoured through
 * LEGACY_ALIASES, canonical first.
 */

export type IntegrationProvider =
  | "meta_app"
  | "oauth_linkedin"
  | "oauth_twitter"
  | "oauth_youtube"
  | "oauth_tiktok"
  | "oauth_shopify"
  | "oauth_bigcommerce"
  | "llm_openai_default"
  | "llm_anthropic_default"
  | "llm_gemini_default"
  | "google_places"
  | "google_workspace"
  | "qdrant"
  | "storage_local"
  | "storage_s3"
  | "storage_do"
  | "storage_wasabi"

export const LEGACY_ALIASES: Partial<Record<IntegrationProvider, string[]>> = {
  meta_app: ["meta"],
  oauth_linkedin: ["linkedin"],
  oauth_shopify: ["shopify"],
  oauth_bigcommerce: ["bigcommerce"],
  llm_openai_default: ["openai"],
  llm_anthropic_default: ["anthropic"],
  llm_gemini_default: ["gemini"],
  google_workspace: ["google"],
  storage_s3: ["s3"],
}

export type IntegrationCredentials = Record<string, unknown>

/** Every slug a canonical provider may be stored under, canonical first. */
export function providerSlugs(provider: IntegrationProvider): string[] {
  return [provider, ...(LEGACY_ALIASES[provider] ?? [])]
}

/** Map any stored slug (canonical or legacy) back to its canonical provider. */
export function canonicalProvider(slug: string): IntegrationProvider | null {
  for (const [canonical, aliases] of Object.entries(LEGACY_ALIASES)) {
    if (aliases?.includes(slug)) return canonical as IntegrationProvider
  }
  return PROVIDERS.includes(slug as IntegrationProvider) ? (slug as IntegrationProvider) : null
}

export const PROVIDERS: IntegrationProvider[] = [
  "meta_app",
  "oauth_linkedin",
  "oauth_twitter",
  "oauth_youtube",
  "oauth_tiktok",
  "oauth_shopify",
  "oauth_bigcommerce",
  "llm_openai_default",
  "llm_anthropic_default",
  "llm_gemini_default",
  "google_places",
  "google_workspace",
  "qdrant",
  "storage_local",
  "storage_s3",
  "storage_do",
  "storage_wasabi",
]

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : value == null ? "" : String(value)
}

/**
 * Decrypted credentials for a provider, or null when the row is missing,
 * disabled, or empty — CredentialResolver::resolve().
 */
export async function resolveIntegration(
  provider: IntegrationProvider,
  mode: "live" | "test" = "live"
): Promise<IntegrationCredentials | null> {
  const slugs = providerSlugs(provider)
  const rows = await prisma.integrationConfig.findMany({
    where: { provider: { in: slugs }, mode },
  })
  // Canonical slug wins over a legacy alias regardless of row id.
  const row = slugs.map((slug) => rows.find((r) => r.provider === slug)).find(Boolean)
  if (!row || !row.enabled) return null

  const creds = decryptJson<IntegrationCredentials>(row.credentials) ?? {}
  return Object.keys(creds).length > 0 ? creds : null
}

// ─── Typed accessors (mirror the Laravel value objects) ─────────────────────

export interface MetaCredentials {
  appId: string
  appSecret: string
  /** System User access token (`system_user_token`), "" when not configured. */
  systemUserToken: string
  /** Global webhook verify token (`verify_token`), "" when not configured. */
  verifyToken: string
  /**
   * Facebook Login for Business configuration ids. The admin catalogue (and
   * Laravel's IntegrationConfig::FIELDS) only collects `config_id_whatsapp` and
   * `config_id_social`; Instagram and Messenger both ride on the social
   * configuration, so those two accessors fall back to it.
   */
  configIdWhatsapp: string
  configIdInstagram: string
  configIdMessenger: string
  configIdSocial: string
  /** Not an admin field — optional override, defaults to DEFAULT_GRAPH_VERSION. */
  graphVersion: string
  raw: IntegrationCredentials
}

/** CredentialResolver::meta(). */
export async function resolveMeta(): Promise<MetaCredentials | null> {
  const creds = await resolveIntegration("meta_app")
  if (!creds) return null
  const appId = str(creds.app_id)
  const appSecret = str(creds.app_secret)
  if (!appId || !appSecret) return null
  return toMeta(creds, appId, appSecret)
}

export const DEFAULT_GRAPH_VERSION = "v21.0"

function toMeta(creds: IntegrationCredentials, appId: string, appSecret: string): MetaCredentials {
  const configIdSocial = str(creds.config_id_social)
  return {
    appId,
    appSecret,
    systemUserToken: str(creds.system_user_token),
    verifyToken: str(creds.verify_token),
    configIdWhatsapp: str(creds.config_id_whatsapp),
    configIdInstagram: str(creds.config_id_instagram) || configIdSocial,
    configIdMessenger: str(creds.config_id_messenger) || configIdSocial,
    configIdSocial,
    graphVersion: str(creds.graph_version) || DEFAULT_GRAPH_VERSION,
    raw: creds,
  }
}

/**
 * Meta credentials without the app_id/app_secret requirement — for callers that
 * only need one optional value (the webhook verify token, the system user
 * token). MetaCredentials in Laravel is equally lenient: resolve() only demands
 * a non-empty credential bag. Missing strings come back as "".
 */
export async function resolveMetaLoose(): Promise<MetaCredentials | null> {
  const creds = await resolveIntegration("meta_app")
  if (!creds) return null
  return toMeta(creds, str(creds.app_id), str(creds.app_secret))
}

export interface OAuthClientCredentials {
  clientId: string
  clientSecret: string
  raw: IntegrationCredentials
}

/**
 * CredentialResolver::oauth($network). Facebook and Instagram share the Meta
 * app (app_id / app_secret), so there is a single place to configure them.
 */
export async function resolveOAuthClient(network: string): Promise<OAuthClientCredentials | null> {
  if (network === "facebook" || network === "instagram") {
    const meta = await resolveMeta()
    return meta ? { clientId: meta.appId, clientSecret: meta.appSecret, raw: meta.raw } : null
  }

  const provider = `oauth_${network}` as IntegrationProvider
  if (!PROVIDERS.includes(provider)) return null

  let creds = await resolveIntegration(provider)
  // YouTube publishing may ride on the Google Workspace OAuth client.
  if (!creds && network === "youtube") creds = await resolveIntegration("google_workspace")
  if (!creds) return null

  // TikTok's field is `client_key` — OAuthClientCredentials::clientId().
  // The trailing fallbacks keep rows written by earlier builds of the port working.
  const clientId = str(creds.client_id) || str(creds.client_key) || str(creds.api_key)
  const clientSecret = str(creds.client_secret) || str(creds.api_secret)
  if (!clientId || !clientSecret) return null
  return { clientId, clientSecret, raw: creds }
}

/** CredentialResolver::googlePlaces() — the row must actually carry an api_key. */
export async function resolveGooglePlacesKey(): Promise<string | null> {
  const creds = await resolveIntegration("google_places")
  const key = str(creds?.api_key)
  return key || null
}

/** CredentialResolver::google() — Google Workspace OAuth client. */
export async function resolveGoogleWorkspace(): Promise<IntegrationCredentials | null> {
  return resolveIntegration("google_workspace")
}

/** CredentialResolver::qdrant(). */
export async function resolveQdrant(): Promise<{ url: string; apiKey: string } | null> {
  const creds = await resolveIntegration("qdrant")
  const url = str(creds?.url ?? creds?.host)
  if (!url) return null
  return { url: url.replace(/\/+$/, ""), apiKey: str(creds?.api_key) }
}

/** System default LLM credentials: CredentialResolver::llm() without a workspace override. */
export async function resolveSystemLlm(
  provider: "openai" | "anthropic" | "gemini"
): Promise<IntegrationCredentials | null> {
  return resolveIntegration(`llm_${provider}_default` as IntegrationProvider)
}

// ─── Storage ────────────────────────────────────────────────────────────────

export const STORAGE_PROVIDERS = [
  "storage_local",
  "storage_s3",
  "storage_do",
  "storage_wasabi",
] as const satisfies readonly IntegrationProvider[]

export type StorageIntegrationProvider = (typeof STORAGE_PROVIDERS)[number]

export function isStorageProvider(slug: string): boolean {
  const canonical = canonicalProvider(slug)
  return canonical !== null && (STORAGE_PROVIDERS as readonly string[]).includes(canonical)
}

/** Every slug (canonical + legacy) a storage row may be stored under. */
export function storageProviderSlugs(): string[] {
  return STORAGE_PROVIDERS.flatMap((p) => providerSlugs(p))
}

export interface StorageIntegrationRow {
  provider: StorageIntegrationProvider
  isDefault: boolean
  /** Decrypted credentials — may be empty (storage_local has none). */
  credentials: IntegrationCredentials
}

/**
 * Enabled live storage rows, one per canonical provider (canonical slug wins
 * over a legacy alias) — the data StorageManager::resolvedDisk() picks from.
 */
export async function resolveStorageConfigs(): Promise<StorageIntegrationRow[]> {
  const rows = await prisma.integrationConfig.findMany({
    where: { provider: { in: storageProviderSlugs() }, mode: "live", enabled: true },
    orderBy: { id: "asc" },
  })
  const out: StorageIntegrationRow[] = []
  for (const provider of STORAGE_PROVIDERS) {
    const row = providerSlugs(provider)
      .map((slug) => rows.find((r) => r.provider === slug))
      .find(Boolean)
    if (!row) continue
    out.push({
      provider,
      isDefault: row.is_default,
      credentials: decryptJson<IntegrationCredentials>(row.credentials) ?? {},
    })
  }
  return out
}

// ─── SMS platform defaults ───────────────────────────────────────────────────

/**
 * Admin-configured platform-default credentials for an SMS gateway — the
 * `sms_<provider>_default` row CredentialResolver::sms() falls back to when the
 * workspace has no SmsProviderConfig of its own. Null when missing, disabled or
 * empty (same rules as resolveIntegration()).
 */
export async function resolveSmsDefault(
  provider: string
): Promise<Record<string, string> | null> {
  const row = await prisma.integrationConfig.findFirst({
    where: { provider: `sms_${provider}_default`, mode: "live" },
  })
  if (!row || !row.enabled) return null
  const creds = decryptJson<IntegrationCredentials>(row.credentials) ?? {}
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(creds)) {
    if (v != null && v !== "") out[k] = String(v)
  }
  return Object.keys(out).length > 0 ? out : null
}

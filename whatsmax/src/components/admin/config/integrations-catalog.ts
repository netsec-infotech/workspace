/**
 * Integration provider catalog — mirrors IntegrationConfig::PROVIDERS / LABELS /
 * CATEGORIES / FIELDS (app/Modules/Integrations/Models/IntegrationConfig.php).
 *
 * Provider slugs are Laravel's canonical ones (`meta_app`, `oauth_linkedin`,
 * `llm_openai_default`, `google_workspace`, `storage_s3`, …) — the same slugs
 * the credential resolver reads. Rows written by earlier builds under a short
 * slug (`meta`, `linkedin`, `openai`, `google`, `s3`, …) are mapped back to
 * their canonical provider through LEGACY_PROVIDER_ALIASES and rewritten to the
 * canonical slug on the next save.
 *
 * This file is imported by client components: keep it free of server imports.
 */

export type IntegrationField = {
  key: string
  label: string
  secret?: boolean
  /** Shown as a required marker only — Laravel does not enforce it server-side either. */
  required?: boolean
  hint?: string
}

export type ProviderDef = {
  provider: string
  label: string
  category: string
  fields: IntegrationField[]
}

export const PROVIDERS: ProviderDef[] = [
  {
    provider: "meta_app",
    label: "Meta App (WhatsApp / Instagram / Messenger / Facebook)",
    category: "Meta",
    fields: [
      { key: "app_id", label: "App ID" },
      { key: "app_secret", label: "App Secret", secret: true },
      { key: "system_user_token", label: "System User Access Token", secret: true },
      { key: "verify_token", label: "Webhook Verify Token" },
      {
        key: "config_id_whatsapp",
        label: "Embedded Signup Config ID (WhatsApp)",
        hint: "From Meta App Dashboard → Facebook Login for Business → WhatsApp Embedded Signup configuration",
      },
      {
        key: "config_id_social",
        label: "Embedded Signup Config ID (Instagram / Messenger / Social Posting)",
        hint: "From Meta App Dashboard → Facebook Login for Business → Social Embedded Signup configuration. Also used for Social Media account connect — include pages_show_list, pages_read_engagement, pages_manage_posts, instagram_basic and instagram_content_publish in this configuration.",
      },
    ],
  },
  {
    provider: "llm_openai_default",
    label: "OpenAI (Default)",
    category: "AI / LLM",
    fields: [
      { key: "api_key", label: "API Key", secret: true },
      { key: "organization_id", label: "Organization ID" },
    ],
  },
  {
    provider: "llm_anthropic_default",
    label: "Anthropic Claude (Default)",
    category: "AI / LLM",
    fields: [{ key: "api_key", label: "API Key", secret: true }],
  },
  {
    provider: "llm_gemini_default",
    label: "Google Gemini (Default)",
    category: "AI / LLM",
    fields: [{ key: "api_key", label: "API Key", secret: true }],
  },
  {
    provider: "google_workspace",
    label: "Google Workspace (Sheets / Docs / Calendar / Meet)",
    category: "Google Workspace",
    fields: [
      {
        key: "client_id",
        label: "OAuth Client ID",
        hint: "Google Cloud Console → APIs & Services → Credentials → OAuth client (Web).",
      },
      { key: "client_secret", label: "OAuth Client Secret", secret: true },
      {
        key: "refresh_token",
        label: "Refresh Token",
        secret: true,
        hint: "Offline-access refresh token with Sheets, Docs, Drive, Calendar & Forms scopes (e.g. via the OAuth Playground).",
      },
    ],
  },
  {
    provider: "google_places",
    label: "Google Places API",
    category: "Maps",
    fields: [{ key: "api_key", label: "API Key", secret: true }],
  },
  {
    provider: "qdrant",
    label: "Qdrant Vector Store",
    category: "Vector Store",
    fields: [
      { key: "url", label: "Qdrant URL" },
      { key: "api_key", label: "API Key", secret: true },
    ],
  },
  {
    provider: "oauth_linkedin",
    label: "LinkedIn OAuth",
    category: "Social OAuth",
    fields: [
      { key: "client_id", label: "Client ID" },
      { key: "client_secret", label: "Client Secret", secret: true },
    ],
  },
  {
    provider: "oauth_twitter",
    label: "Twitter / X OAuth",
    category: "Social OAuth",
    fields: [
      { key: "client_id", label: "Client ID" },
      { key: "client_secret", label: "Client Secret", secret: true },
    ],
  },
  {
    provider: "oauth_youtube",
    label: "YouTube / Google OAuth",
    category: "Social OAuth",
    fields: [
      { key: "client_id", label: "Client ID" },
      { key: "client_secret", label: "Client Secret", secret: true },
    ],
  },
  {
    provider: "oauth_tiktok",
    label: "TikTok OAuth",
    category: "Social OAuth",
    fields: [
      { key: "client_key", label: "Client Key" },
      { key: "client_secret", label: "Client Secret", secret: true },
    ],
  },
  {
    provider: "oauth_shopify",
    label: "Shopify App (OAuth)",
    category: "E-Commerce OAuth",
    fields: [
      {
        key: "client_id",
        label: "API Key (Client ID)",
        hint: "From your Shopify Partner app → Client credentials",
      },
      { key: "client_secret", label: "API Secret Key (Client Secret)", secret: true },
    ],
  },
  {
    provider: "oauth_bigcommerce",
    label: "BigCommerce App (OAuth)",
    category: "E-Commerce OAuth",
    fields: [
      { key: "client_id", label: "Client ID", hint: "From your BigCommerce Dev Portal app" },
      { key: "client_secret", label: "Client Secret", secret: true },
    ],
  },
  {
    provider: "storage_local",
    label: "Local Storage (server disk)",
    category: "Storage",
    // No credentials required — uses the server disk.
    fields: [],
  },
  {
    provider: "storage_s3",
    label: "Amazon S3",
    category: "Storage",
    fields: [
      { key: "key", label: "Access Key ID" },
      { key: "secret", label: "Secret Access Key", secret: true },
      { key: "region", label: "Region" },
      { key: "bucket", label: "Bucket Name" },
      { key: "url", label: "Custom URL (optional)" },
      { key: "directory_prefix", label: "Directory Prefix" },
    ],
  },
  {
    provider: "storage_do",
    label: "DigitalOcean Spaces",
    category: "Storage",
    fields: [
      { key: "key", label: "Spaces Access Key" },
      { key: "secret", label: "Spaces Secret Key", secret: true },
      { key: "region", label: "Region (e.g. nyc3)" },
      { key: "bucket", label: "Space Name (bucket)" },
      { key: "endpoint", label: "Endpoint URL" },
      { key: "url", label: "CDN / Custom URL" },
      { key: "directory_prefix", label: "Directory Prefix" },
    ],
  },
  {
    provider: "storage_wasabi",
    label: "Wasabi Cloud Storage",
    category: "Storage",
    fields: [
      { key: "key", label: "Access Key ID" },
      { key: "secret", label: "Secret Access Key", secret: true },
      { key: "region", label: "Region (e.g. us-east-1)" },
      { key: "bucket", label: "Bucket Name" },
      { key: "endpoint", label: "Endpoint URL" },
      { key: "url", label: "Custom URL (optional)" },
      { key: "directory_prefix", label: "Directory Prefix" },
    ],
  },
]

/**
 * Credential keys Laravel marks `required => false`; every other catalogue
 * field is required (IntegrationConfig::FIELDS).
 */
const OPTIONAL_FIELDS: Record<string, string[]> = {
  meta_app: ["system_user_token", "verify_token", "config_id_whatsapp", "config_id_social"],
  llm_openai_default: ["organization_id"],
  qdrant: ["api_key"],
  storage_s3: ["url", "directory_prefix"],
  storage_do: ["url", "directory_prefix"],
  storage_wasabi: ["url", "directory_prefix"],
}

for (const def of PROVIDERS) {
  const optional = OPTIONAL_FIELDS[def.provider] ?? []
  for (const field of def.fields) field.required = !optional.includes(field.key)
}

/** Short slugs written by earlier builds of the port → canonical Laravel slug. */
export const LEGACY_PROVIDER_ALIASES: Record<string, string> = {
  meta: "meta_app",
  linkedin: "oauth_linkedin",
  shopify: "oauth_shopify",
  bigcommerce: "oauth_bigcommerce",
  openai: "llm_openai_default",
  anthropic: "llm_anthropic_default",
  gemini: "llm_gemini_default",
  google: "google_workspace",
  s3: "storage_s3",
}

/** Canonical slug for any stored slug; unknown (custom) slugs pass through. */
export function canonicalSlug(provider: string): string {
  return LEGACY_PROVIDER_ALIASES[provider] ?? provider
}

/** Every slug (canonical first, then legacy) a provider may be stored under. */
export function slugsFor(provider: string): string[] {
  const canonical = canonicalSlug(provider)
  const legacy = Object.entries(LEGACY_PROVIDER_ALIASES)
    .filter(([, c]) => c === canonical)
    .map(([l]) => l)
  return [canonical, ...legacy]
}

export const STORAGE_PROVIDERS = ["storage_local", "storage_s3", "storage_do", "storage_wasabi"]

export function isStorageSlug(provider: string): boolean {
  return STORAGE_PROVIDERS.includes(canonicalSlug(provider))
}

/** Category display order — Laravel's Index groups in IntegrationConfig::CATEGORIES order. */
export const CATEGORY_ORDER = [
  "Meta",
  "Social OAuth",
  "E-Commerce OAuth",
  "AI / LLM",
  "Maps",
  "Google Workspace",
  "Vector Store",
  "Storage",
]

/** Catalogue entry for a stored slug (legacy slugs resolve to their canonical provider). */
export function providerDef(provider: string): ProviderDef | undefined {
  const canonical = canonicalSlug(provider)
  return PROVIDERS.find((p) => p.provider === canonical)
}

/**
 * OAuth redirect URL the admin must register with the platform
 * (IntegrationConfigController@edit `callbackUrl`). These are the PORT's real
 * callback routes — src/app/api/app/ecommerce/oauth/[platform]/callback.
 */
export function oauthCallbackPath(provider: string): string | null {
  switch (canonicalSlug(provider)) {
    case "oauth_shopify":
      return "/api/app/ecommerce/oauth/shopify/callback"
    case "oauth_bigcommerce":
      return "/api/app/ecommerce/oauth/bigcommerce/callback"
    default:
      return null
  }
}

/** Known secret credential keys across providers (so unknown providers still mask sanely). */
export const SECRET_KEY_HINTS = new Set([
  "api_key",
  "app_secret",
  "client_secret",
  "secret",
  "secret_key",
  "system_user_token",
  "refresh_token",
  "auth_token",
  "key_secret",
  "private_key",
  "password",
  "token",
])

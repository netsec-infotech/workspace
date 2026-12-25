import { BRAND_LOGOS, type BrandLogoEntry } from "@/lib/brand-logos.generated"

/**
 * Brand-logo resolution — turns whatever id or name a surface happens to hold
 * (SMS provider key, payment gateway key, integration provider key, channel
 * key, or an admin-typed marketing label) into the official mark downloaded by
 * `scripts/brand-logos/fetch.mjs`.
 *
 * Resolution order: explicit alias -> exact generated key -> normalised key.
 * Anything unresolved returns null and the caller falls back to an initials
 * chip, so an unknown brand degrades instead of breaking.
 */

export type ResolvedBrand = BrandLogoEntry & { key: string }

/** Lowercase alphanumerics only — "Google Workspace" and "google_workspace" collapse to one key. */
function normalize(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9]/g, "")
}

/**
 * Non-obvious ids and display names mapped onto generated brand keys. Keys are
 * normalised on both sides, so "oauth_twitter", "OAuth Twitter" and
 * "oauthtwitter" all hit the same entry.
 */
const ALIASES: Record<string, string> = {
  // Integration provider ids (admin integrations catalog)
  metaapp: "meta",
  metabusiness: "meta",
  facebook: "meta",
  llmopenaidefault: "openai",
  llmanthropicdefault: "anthropic",
  llmgeminidefault: "gemini",
  googlegemini: "gemini",
  claude: "anthropic",
  chatgpt: "openai",
  googleworkspace: "google",
  googleplaces: "google_maps",
  googlemaps: "google_maps",
  oauthlinkedin: "linkedin",
  oauthtwitter: "x",
  twitter: "x",
  oauthyoutube: "youtube",
  oauthtiktok: "tiktok",
  oauthshopify: "shopify",
  oauthbigcommerce: "bigcommerce",
  storages3: "amazon_s3",
  amazons3: "amazon_s3",
  s3: "amazon_s3",
  awss3: "amazon_s3",
  storagedo: "digitalocean",
  digitaloceanspaces: "digitalocean",
  storagewasabi: "wasabi",

  // SMS gateway keys
  vonage: "nexmo",
  vonagenexmo: "nexmo",
  amazonsns: "amazon_sns",
  awssns: "amazon_sns",
  aws: "amazon_sns",
  smsdotbd: "sms_dot_bd",
  smsbd: "smsbd",
  bulksmsbangladesh: "bulksmsbd",
  mimsmsbd: "mimsms",
  revesystems: "reve",

  // Payment gateway keys
  tappayments: "tap",
  mercadopago: "mercadopago",
  iyzipay: "iyzico",

  // Channels
  whatsappqr: "whatsapp",
  whatsappcloudapi: "whatsapp",
  whatsappbusiness: "whatsapp",
  instagramdm: "instagram",
  facebookmessenger: "messenger",
}

/** Generated keys indexed by their normalised form, for id spellings like `amazon_sns`. */
const BY_NORMALIZED: Record<string, string> = Object.fromEntries(
  Object.keys(BRAND_LOGOS).map((key) => [normalize(key), key])
)

/** Brand labels indexed by their normalised form, so display names resolve too. */
const BY_LABEL: Record<string, string> = Object.fromEntries(
  Object.entries(BRAND_LOGOS).map(([key, entry]) => [normalize(entry.label), key])
)

/**
 * Resolve an id or display name to its brand entry, or null when the brand has
 * no registered mark.
 */
export function resolveBrand(input: string | null | undefined): ResolvedBrand | null {
  if (!input) return null
  const n = normalize(input)
  if (!n) return null
  const key = ALIASES[n] ?? BY_NORMALIZED[n] ?? BY_LABEL[n]
  const entry = key ? BRAND_LOGOS[key] : undefined
  return entry && key ? { ...entry, key } : null
}

/** Two-letter chip text for a brand with no artwork. */
export function brandInitials(label: string): string {
  const words = label.split(/[\s/._-]+/).filter(Boolean)
  const raw = words.length > 1 ? words[0][0] + words[1][0] : label.slice(0, 2)
  return raw.toUpperCase()
}

export { BRAND_LOGOS }
export type { BrandLogoEntry }

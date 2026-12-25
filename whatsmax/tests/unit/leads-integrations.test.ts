import { describe, it, expect } from "vitest"
import {
  canonicalProvider,
  providerSlugs,
  isStorageProvider,
  storageProviderSlugs,
  PROVIDERS as RESOLVER_PROVIDERS,
} from "@/modules/integrations/credential-resolver"
import { testerKind } from "@/modules/integrations/connection-tester"
import {
  PROVIDERS as CATALOG_PROVIDERS,
  canonicalSlug,
  slugsFor,
  oauthCallbackPath,
  providerDef,
  isStorageSlug,
} from "@/components/admin/config/integrations-catalog"
import { SETUP_GUIDES } from "@/components/admin/config/integrations-guides"
import {
  redactKey,
  describePlacesStatus,
  normalizeLeadPhone,
  splitLeadName,
  maskLead,
  TOKEN_RETRY_DELAYS_MS,
  PLACES_KEY_MISSING,
} from "@/modules/leads/services/lead-service"
import { rescoreDedupId } from "@/modules/leads/services/rescore-dispatch"
import {
  scoreLead,
  effectiveWeights,
  effectiveThresholds,
  DEFAULT_WEIGHTS,
  DEFAULT_THRESHOLDS,
} from "@/modules/leads/services/lead-scorer"

/**
 * Pure logic of the integrations vault + leads module. The slug tables are what
 * keep the admin catalogue, the credential resolver and every consumer in
 * agreement — drift between them is how LinkedIn/Meta credentials became
 * unreachable in the first place.
 */

const LARAVEL_PROVIDERS = [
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

describe("integrations catalogue ↔ resolver slug agreement", () => {
  it("catalogue writes exactly IntegrationConfig::PROVIDERS", () => {
    expect(CATALOG_PROVIDERS.map((p) => p.provider).sort()).toEqual([...LARAVEL_PROVIDERS].sort())
    expect([...RESOLVER_PROVIDERS].sort()).toEqual([...LARAVEL_PROVIDERS].sort())
  })

  it("maps every legacy slug the old catalogue wrote back to its canonical provider", () => {
    const legacy: Record<string, string> = {
      meta: "meta_app",
      linkedin: "oauth_linkedin",
      openai: "llm_openai_default",
      anthropic: "llm_anthropic_default",
      gemini: "llm_gemini_default",
      google: "google_workspace",
      s3: "storage_s3",
      shopify: "oauth_shopify",
      bigcommerce: "oauth_bigcommerce",
    }
    for (const [old, canonical] of Object.entries(legacy)) {
      expect(canonicalSlug(old), old).toBe(canonical)
      expect(canonicalProvider(old), old).toBe(canonical)
      expect(providerDef(old)?.provider, old).toBe(canonical)
    }
  })

  it("lists the canonical slug first so it wins over a legacy row", () => {
    expect(providerSlugs("meta_app")).toEqual(["meta_app", "meta"])
    expect(slugsFor("meta")).toEqual(["meta_app", "meta"])
    expect(providerSlugs("qdrant")).toEqual(["qdrant"])
  })

  it("passes custom slugs through and rejects them as canonical providers", () => {
    expect(canonicalSlug("my_custom")).toBe("my_custom")
    expect(canonicalProvider("my_custom")).toBeNull()
  })

  it("recognises storage providers under canonical and legacy slugs", () => {
    expect(isStorageProvider("s3")).toBe(true)
    expect(isStorageSlug("s3")).toBe(true)
    expect(isStorageProvider("storage_local")).toBe(true)
    expect(isStorageProvider("meta_app")).toBe(false)
    expect(storageProviderSlugs()).toContain("s3")
    expect(storageProviderSlugs()).toContain("storage_wasabi")
  })

  it("marks required fields like IntegrationConfig::FIELDS", () => {
    const meta = providerDef("meta_app")!
    const req = (k: string) => meta.fields.find((f) => f.key === k)!.required
    expect(req("app_id")).toBe(true)
    expect(req("app_secret")).toBe(true)
    expect(req("verify_token")).toBe(false)
    expect(req("config_id_social")).toBe(false)
    expect(providerDef("qdrant")!.fields.find((f) => f.key === "api_key")!.required).toBe(false)
    expect(providerDef("storage_s3")!.fields.find((f) => f.key === "bucket")!.required).toBe(true)
    expect(providerDef("oauth_tiktok")!.fields.map((f) => f.key)).toEqual(["client_key", "client_secret"])
  })

  it("exposes the port's real ecommerce OAuth callback paths", () => {
    expect(oauthCallbackPath("oauth_shopify")).toBe("/api/app/ecommerce/oauth/shopify/callback")
    expect(oauthCallbackPath("bigcommerce")).toBe("/api/app/ecommerce/oauth/bigcommerce/callback")
    expect(oauthCallbackPath("meta_app")).toBeNull()
  })

  it("has a setup guide for every catalogue provider except local storage, with port URLs", () => {
    for (const p of CATALOG_PROVIDERS) {
      if (p.provider === "storage_local") continue
      expect(SETUP_GUIDES[p.provider], p.provider).toBeTruthy()
    }
    const text = JSON.stringify(SETUP_GUIDES)
    expect(text).toContain("/api/webhooks/whatsapp/{VERIFY_TOKEN}")
    expect(text).toContain("/api/webhooks/meta/{VERIFY_TOKEN}")
    expect(text).toContain("/api/app/social/oauth/linkedin/callback")
    expect(text).not.toContain("/auth/linkedin/callback")
    expect(text).not.toContain("{your-domain}")
  })
})

describe("connection tester dispatch", () => {
  it("dispatches by canonical provider / prefix, so legacy rows get a real probe", () => {
    expect(testerKind("meta")).toBe("meta")
    expect(testerKind("meta_app")).toBe("meta")
    expect(testerKind("openai")).toBe("llm")
    expect(testerKind("llm_anthropic_default")).toBe("llm")
    expect(testerKind("linkedin")).toBe("oauth")
    expect(testerKind("oauth_tiktok")).toBe("oauth")
    expect(testerKind("s3")).toBe("storage")
    expect(testerKind("google_places")).toBe("google_places")
    expect(testerKind("google")).toBe("google_workspace")
    expect(testerKind("qdrant")).toBe("qdrant")
    expect(testerKind("sms_twilio_default")).toBe("sms")
    expect(testerKind("something_else")).toBe("none")
  })
})

describe("leads scraper helpers", () => {
  it("redacts the API key from error text (GooglePlacesScraper::redactKey)", () => {
    const key = "AIzaSyVERYSECRET123"
    const msg = `cURL error 6 for https://maps.googleapis.com/x?query=a&key=${key}: ${key}`
    const out = redactKey(msg, key)
    expect(out).not.toContain(key)
    expect(out).toContain("key=[redacted]")
    // Belt and braces: a key that never passed through apiKey is still stripped.
    expect(redactKey("GET ...?key=OTHER_SECRET&q=x", null)).toBe("GET ...?key=[redacted]&q=x")
  })

  it("describes Places statuses with Google's own error text", () => {
    expect(describePlacesStatus("REQUEST_DENIED", { error_message: "bad key" })).toBe(
      "Google rejected the API key (check the key, its referrer/IP restrictions, and that Places API + billing are enabled). Google said: bad key"
    )
    expect(describePlacesStatus("OVER_QUERY_LIMIT", {})).toContain("quota exceeded")
    expect(describePlacesStatus("WEIRD", {})).toBe("Google Places returned status WEIRD.")
  })

  it("uses the 2/3/5 s page-token backoff and the Laravel missing-key message", () => {
    expect(TOKEN_RETRY_DELAYS_MS).toEqual([2000, 3000, 5000])
    expect(PLACES_KEY_MISSING).toBe("Google Places API key not configured.")
  })

  it("normalises international numbers to E.164 and leaves local formats alone", () => {
    expect(normalizeLeadPhone("+1 212-555-0100")).toBe("+12125550100")
    expect(normalizeLeadPhone("(212) 555-0100")).toBe("(212) 555-0100")
    expect(normalizeLeadPhone("  ")).toBeNull()
    expect(normalizeLeadPhone(null)).toBeNull()
  })

  it("splits a business name like explode(' ', $name, 2)", () => {
    expect(splitLeadName("Joe's Pizza Downtown")).toEqual(["Joe's", "Pizza Downtown"])
    expect(splitLeadName("Solo")).toEqual(["Solo", null])
    expect(splitLeadName("")).toEqual([null, null])
  })

  it("is a no-op outside demo mode (tests run with APP_DEMO_MODE=false)", () => {
    const lead = { name: "Real Name", phone: "+15551234567", website: "https://x.test" }
    expect(maskLead(lead)).toEqual(lead)
  })

  it("builds a BullMQ-safe deduplication id (no ':')", () => {
    expect(rescoreDedupId(42)).toBe("rescore-workspace-42")
    expect(rescoreDedupId(42)).not.toContain(":")
  })
})

describe("lead scorer", () => {
  const settings = { weights: { ...DEFAULT_WEIGHTS }, thresholds: { ...DEFAULT_THRESHOLDS } }

  it("gives a fully-signalled lead a hot score of 100", () => {
    const r = scoreLead(
      { phone: "+1", website: "https://x", rating: 5, review_count: 500 },
      settings
    )
    expect(r.score).toBe(100)
    expect(r.band).toBe("hot")
    expect(r.breakdown.map((b) => b.rule)).toEqual(Object.keys(DEFAULT_WEIGHTS))
  })

  it("scores an empty lead cold with a zero", () => {
    const r = scoreLead({ phone: null, website: null, rating: null, review_count: 0 }, settings)
    expect(r.score).toBe(0)
    expect(r.band).toBe("cold")
  })

  it("rescales custom weights to 100 and ignores unknown rules", () => {
    const weights = effectiveWeights({ has_phone: 50, rating: 0, review_volume: 0, has_website: 30, bogus: 99 })
    expect(Object.keys(weights).sort()).toEqual(Object.keys(DEFAULT_WEIGHTS).sort())
    const r = scoreLead(
      { phone: "+1", website: null, rating: null, review_count: 0 },
      { weights, thresholds: effectiveThresholds(null) }
    )
    // 50 of 80 total weight → 63 of 100 → warm under the default 70/40 thresholds.
    expect(r.score).toBe(63)
    expect(r.band).toBe("warm")
  })
})

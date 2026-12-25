import { describe, it, expect } from "vitest"
import {
  SMS_PROVIDERS,
  SMS_PROVIDER_FIELDS,
  SMS_PROVIDER_LABELS,
  isMaskedValue,
  maskCredentials,
  mergeCredentials,
  hasCredentials,
} from "@/modules/broadcasting/services/sms-fields"
import { selectSmsConfig } from "@/modules/broadcasting/services/sms-manager"
import { hasSmsDriver } from "@/modules/broadcasting/services/sms-driver"

/**
 * The gateway screen, the drivers and SmsDriverManager must agree on
 * credential keys — the port previously showed `access_key` for MessageBird
 * while the driver read `api_key`, so every save silently produced a 401.
 */

describe("sms-fields catalogue", () => {
  it("lists all 15 Laravel providers with labels and fields", () => {
    expect(SMS_PROVIDERS).toHaveLength(15)
    expect(SMS_PROVIDERS).toContain("msg91")
    for (const p of SMS_PROVIDERS) {
      expect(SMS_PROVIDER_LABELS[p]).toBeTruthy()
      expect(SMS_PROVIDER_FIELDS[p].length).toBeGreaterThan(0)
      expect(SMS_PROVIDER_FIELDS[p].some((f) => f.required)).toBe(true)
    }
  })

  it("declares the exact keys each driver reads (SmsProviderController::FIELDS)", () => {
    const keys = (p: (typeof SMS_PROVIDERS)[number]) => SMS_PROVIDER_FIELDS[p].map((f) => f.key)
    expect(keys("twilio")).toEqual(["account_sid", "auth_token", "from_number"])
    expect(keys("messagebird")).toEqual(["api_key", "originator"])
    expect(keys("smsbd")).toEqual(["api_key", "sender"])
    expect(keys("fast2sms")).toEqual(["api_key", "sender_id", "route"])
    expect(keys("msg91")).toEqual(["auth_key", "sender_id", "route", "dlt_te_id"])
    expect(keys("amazon_sns")).toEqual(["access_key", "secret_key", "region", "sender_id", "sms_type"])
    expect(keys("bulksmsbd")).toEqual(["api_key", "sender_id"])
  })

  it("has a real driver registered for every provider (incl. the new MSG91 port)", () => {
    for (const p of SMS_PROVIDERS) expect(hasSmsDriver(p), p).toBe(true)
    expect(hasSmsDriver("carrier_pigeon")).toBe(false)
  })
})

describe("credential masking + merge (SmsProviderController::update)", () => {
  it("masks stored values and keeps blanks blank", () => {
    expect(maskCredentials({ api_key: "abc", originator: "" })).toEqual({
      api_key: "••••••••••••",
      originator: "",
    })
  })

  it("recognises masked echoes", () => {
    expect(isMaskedValue("••••••••••••")).toBe(true)
    expect(isMaskedValue("•abc")).toBe(true)
    expect(isMaskedValue("abc")).toBe(false)
    expect(isMaskedValue("")).toBe(false)
  })

  it("keeps stored values for blank / null / masked input and replaces the rest", () => {
    const merged = mergeCredentials(
      "twilio",
      { account_sid: "AC1", auth_token: "tok", from_number: "+1" },
      { account_sid: "••••••••••••", auth_token: "", from_number: "+2", bogus: "x" }
    )
    expect(merged).toEqual({ account_sid: "AC1", auth_token: "tok", from_number: "+2" })
  })

  it("drops keys that are not declared for the provider", () => {
    expect(mergeCredentials("messagebird", {}, { access_key: "nope", api_key: "k" })).toEqual({ api_key: "k" })
  })

  it("hasCredentials is false for an empty blob", () => {
    expect(hasCredentials({})).toBe(false)
    expect(hasCredentials(null)).toBe(false)
    expect(hasCredentials({ api_key: "k" })).toBe(true)
  })
})

describe("SmsDriverManager::forWorkspace selection", () => {
  const row = (provider: string, is_default = false, creds: Record<string, string> = { api_key: "k" }) => ({
    provider,
    is_default,
    sender_id: null,
    credentials: creds,
  })

  it("prefers the workspace default row", () => {
    const sel = selectSmsConfig([row("nexmo"), row("smsbd", true)], {})
    expect(sel?.provider).toBe("smsbd")
    expect(sel?.source).toBe("workspace")
  })

  it("walks providers in priority order when nothing is flagged default", () => {
    const sel = selectSmsConfig([row("smsbd"), row("nexmo")], {})
    expect(sel?.provider).toBe("nexmo")
  })

  it("falls back to the admin platform default (sms_<provider>_default)", () => {
    const sel = selectSmsConfig([], { twilio: null, nexmo: { api_key: "sys", api_secret: "s" } })
    expect(sel).toEqual({
      provider: "nexmo",
      senderId: null,
      credentials: { api_key: "sys", api_secret: "s" },
      source: "platform",
    })
  })

  it("ignores workspace rows without credentials", () => {
    const sel = selectSmsConfig([row("twilio", false, {})], { twilio: { account_sid: "a", auth_token: "b" } })
    expect(sel?.source).toBe("platform")
  })

  it("returns null when nothing is configured anywhere", () => {
    expect(selectSmsConfig([], {})).toBeNull()
  })
})

import { describe, it, expect } from "vitest"
import {
  LANDING_DEFAULTS,
  LANDING_ENABLED_KEY,
  LANDING_KEYS,
  collect,
  collectPlain,
  isOn,
  legacyToSettings,
  lines,
  lv,
  resolveLandingSettings,
  resolveNavLink,
} from "@/modules/marketing/landing-settings"

/**
 * The key catalogue mirrors LandingPageController::defaults(), plus the keys for
 * channels Laravel never shipped. Pinning the count is what stops a key being
 * dropped or duplicated by a careless edit, so raise it deliberately — and say
 * what was added — rather than loosening the assertion.
 *
 * 241 = Laravel's catalogue.
 * +3   = `channel_6_{key,title,desc}` for the Telegram card.
 * +3   = `channel_7_{key,title,desc}` for the WeChat card.
 */
const EXPECTED_KEY_COUNT = 247

describe("landing-settings/catalogue", () => {
  it("has every key exactly once, all under the landing. prefix", () => {
    expect(LANDING_KEYS).toHaveLength(EXPECTED_KEY_COUNT)
    expect(LANDING_KEYS.every((k) => k.startsWith("landing."))).toBe(true)
    expect(new Set(LANDING_KEYS).size).toBe(EXPECTED_KEY_COUNT)
  })

  it("keeps the :brand token in the defaults rather than a literal name", () => {
    expect(LANDING_DEFAULTS["landing.seo_title"]).toContain(":brand")
    expect(LANDING_DEFAULTS[LANDING_ENABLED_KEY]).toBe("1")
  })
})

describe("landing-settings/resolveLandingSettings", () => {
  it("prefers a stored row, then the legacy blob, then the default", () => {
    const legacy = JSON.stringify({ hero_title: "Legacy title", cta_title: "Legacy CTA" })
    const out = resolveLandingSettings({ "landing.hero_title": "Stored title" }, legacy)
    expect(out["landing.hero_title"]).toBe("Stored title")
    expect(out["landing.cta_title"]).toBe("Legacy CTA")
    expect(out["landing.why_title"]).toBe(LANDING_DEFAULTS["landing.why_title"])
  })

  it("keeps an admin's deliberately empty value empty", () => {
    const out = resolveLandingSettings({ "landing.hero_badge": "" })
    expect(out["landing.hero_badge"]).toBe("")
  })

  it("returns every key even with nothing stored", () => {
    expect(Object.keys(resolveLandingSettings({}))).toHaveLength(EXPECTED_KEY_COUNT)
  })
})

describe("landing-settings/legacyToSettings", () => {
  it("maps the old JSON blob onto Laravel's keys, blanking unused feature slots", () => {
    const out = legacyToSettings(
      JSON.stringify({
        page_enabled: false,
        features: [{ title: "Only one", description: "desc" }],
      })
    )
    expect(out[LANDING_ENABLED_KEY]).toBe("0")
    expect(out["landing.feature_1_title"]).toBe("Only one")
    expect(out["landing.feature_1_desc"]).toBe("desc")
    expect(out["landing.feature_2_title"]).toBe("")
    expect(out["landing.feature_9_desc"]).toBe("")
  })

  it("ignores garbage", () => {
    expect(legacyToSettings("not json")).toEqual({})
    expect(legacyToSettings(null)).toEqual({})
    expect(legacyToSettings("42")).toEqual({})
  })
})

describe("landing-settings/helpers", () => {
  const settings = resolveLandingSettings({
    "landing.metric_2_value": "",
    "landing.problem_3": "   ",
    "landing.faq_enabled": "0",
  })

  it("collects numbered families and drops rows whose required field is blank", () => {
    const metrics = collect(settings, "metric", 4, ["value", "label"] as const, "value")
    expect(metrics).toHaveLength(3)
    expect(metrics[0]).toEqual({ value: "50M+", label: "Messages delivered" })
  })

  it("collects plain numbered lists", () => {
    expect(collectPlain(settings, "problem", 4)).toHaveLength(3)
  })

  it("reads toggles with Laravel's '1' convention", () => {
    expect(isOn(settings, "landing.hero_enabled")).toBe(true)
    expect(isOn(settings, "landing.faq_enabled")).toBe(false)
    expect(isOn({}, "landing.nonexistent_enabled")).toBe(true)
  })

  it("splits textarea lines", () => {
    expect(lines("A\r\n B \n\n")).toEqual(["A", "B"])
    expect(lines(lv(settings, "intcat_4_items"))).toEqual(["Stripe", "PayPal", "Paddle"])
  })

  it("resolves navbar links: dynamic uses the app route, static uses the URL", () => {
    expect(resolveNavLink(settings, "signin", "/login", "Sign In")).toEqual({
      label: "Sign In",
      href: "/login",
      external: false,
    })
    const custom = resolveLandingSettings({
      "landing.getstarted_link_type": "static",
      "landing.getstarted_link_url": "https://example.com/go",
      "landing.getstarted_label": "",
    })
    expect(resolveNavLink(custom, "getstarted", "/register", "Get Started")).toEqual({
      label: "Get Started",
      href: "https://example.com/go",
      external: true,
    })
    // Static without a URL falls back to the app route.
    const blank = resolveLandingSettings({ "landing.signin_link_type": "static" })
    expect(resolveNavLink(blank, "signin", "/login", "Sign In").href).toBe("/login")
  })
})

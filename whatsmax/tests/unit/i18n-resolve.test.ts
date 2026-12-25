import { describe, it, expect } from "vitest"
import { matchAcceptLanguage, parseAcceptLanguage, resolveLocale } from "@/i18n/resolve"

/** SetLocale::handle — user → workspace → cookie → Accept-Language → default. */
describe("i18n resolveLocale", () => {
  const enabled = ["en", "fr", "ar"]

  it("prefers the user's stored locale when enabled", () => {
    expect(
      resolveLocale({ user: "fr", workspace: "ar", cookie: "ar", enabled, defaultLocale: "en" })
    ).toBe("fr")
  })

  it("skips a user locale that is not enabled and falls through to the workspace", () => {
    expect(
      resolveLocale({ user: "de", workspace: "ar", cookie: "fr", enabled, defaultLocale: "en" })
    ).toBe("ar")
  })

  it("uses the cookie for guests, admins and users without a preference", () => {
    expect(resolveLocale({ cookie: "fr", enabled, defaultLocale: "en" })).toBe("fr")
    expect(resolveLocale({ user: null, workspace: null, cookie: "FR", enabled, defaultLocale: "en" })).toBe(
      "fr"
    )
  })

  it("ignores a disabled cookie value", () => {
    expect(resolveLocale({ cookie: "de", enabled, defaultLocale: "en" })).toBe("en")
  })

  it("falls back to Accept-Language, matching base languages", () => {
    expect(
      resolveLocale({ acceptLanguage: "de-DE,de;q=0.9,fr-CA;q=0.8", enabled, defaultLocale: "en" })
    ).toBe("fr")
    expect(resolveLocale({ acceptLanguage: "ar-SA", enabled, defaultLocale: "en" })).toBe("ar")
  })

  it("uses the registry default when nothing else matches", () => {
    expect(resolveLocale({ acceptLanguage: "ja", enabled, defaultLocale: "fr" })).toBe("fr")
  })

  it("coerces a default that is not enabled into the enabled set", () => {
    expect(resolveLocale({ enabled: ["fr", "ar"], defaultLocale: "en" })).toBe("fr")
    expect(resolveLocale({ enabled: [], defaultLocale: "xx" })).toBe("en")
  })
})

describe("parseAcceptLanguage", () => {
  it("orders by quality then position and drops wildcards/zero weights", () => {
    expect(parseAcceptLanguage("fr;q=0.5, en-US, en;q=0.9, *;q=0.1, de;q=0")).toEqual([
      "en-us",
      "en",
      "fr",
    ])
    expect(parseAcceptLanguage(null)).toEqual([])
    expect(parseAcceptLanguage("")).toEqual([])
  })

  it("matches exact tags before base languages", () => {
    expect(matchAcceptLanguage(["pt-br", "en"], ["en", "pt"])).toBe("pt")
    expect(matchAcceptLanguage(["zh-cn"], ["cn", "zh"])).toBe("zh")
    expect(matchAcceptLanguage(["ja"], ["en"])).toBeNull()
  })
})

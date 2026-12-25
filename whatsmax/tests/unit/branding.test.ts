import { describe, it, expect } from "vitest"
import {
  BRANDING_SETTING_KEYS,
  brandify,
  brandingFromSettings,
  brandingHead,
  envBranding,
  mailFromName,
  type Branding,
} from "@/lib/branding"

/**
 * The runtime branding merge — Laravel's BrandingServiceProvider +
 * HandleInertiaRequests::brandingShare, minus the database.
 */
const fallback: Branding = {
  appName: "Fallback",
  tagline: "Fallback tagline",
  supportEmail: "help@fallback.test",
  docsUrl: "",
  primaryColor: null,
  secondaryColor: null,
  fontFamily: null,
  logoUrl: null,
  faviconUrl: null,
}

describe("branding/brandingFromSettings", () => {
  it("prefers Laravel's keys, then the first port's app.* keys, then env", () => {
    expect(brandingFromSettings({ app_name: "Acme", "app.name": "Old" }, fallback).appName).toBe("Acme")
    expect(brandingFromSettings({ "app.name": "Old" }, fallback).appName).toBe("Old")
    expect(brandingFromSettings({}, fallback).appName).toBe("Fallback")
    expect(brandingFromSettings({ app_name: "   " }, fallback).appName).toBe("Fallback")
  })

  it("only accepts valid colours and whitelisted fonts", () => {
    const b = brandingFromSettings(
      { primary_color: "#123456", secondary_color: "red", font_family: "inter" },
      fallback
    )
    expect(b.primaryColor).toBe("#123456")
    expect(b.secondaryColor).toBeNull()
    expect(b.fontFamily).toBe("inter")
    expect(brandingFromSettings({ font_family: "papyrus" }, fallback).fontFamily).toBeNull()
  })

  it("carries the resolved asset URLs", () => {
    const b = brandingFromSettings({}, fallback, { logoUrl: "/storage/l.png", faviconUrl: null })
    expect(b.logoUrl).toBe("/storage/l.png")
    expect(b.faviconUrl).toBeNull()
  })

  it("reads every key the loader queries for", () => {
    for (const key of ["app_name", "app_tagline", "support_email", "docs_url", "primary_color", "secondary_color", "font_family", "app_logo_path", "app_favicon_path", "app.name"]) {
      expect(BRANDING_SETTING_KEYS).toContain(key)
    }
  })
})

describe("branding/brandify", () => {
  it("replaces every :brand token and tolerates null", () => {
    expect(brandify("Why :brand? Because :brand.", "Acme")).toBe("Why Acme? Because Acme.")
    expect(brandify(null, "Acme")).toBe("")
  })
})

describe("branding/mailFromName", () => {
  it("follows the brand unless MAIL_FROM_NAME was set to something else", () => {
    const branded = { ...fallback, appName: "Acme" }
    const custom = process.env.MAIL_FROM_NAME
    // The env default tracks APP_NAME (BrandingServiceProvider re-points it);
    // an operator's explicit from-name is left alone.
    const tracksBrand = !custom || custom === envBranding().appName || custom === "WhatsMax" || custom === "WhatsMe"
    expect(mailFromName(branded)).toBe(tracksBrand ? "Acme" : custom)
  })
})

describe("branding/brandingHead", () => {
  it("is empty for the build palette and populated for a chosen theme", () => {
    expect(brandingHead(fallback)).toEqual({ css: "", fontHref: null })
    const head = brandingHead({ ...fallback, primaryColor: "#ff5722", fontFamily: "rubik" })
    expect(head.css).toContain("--primary:#ff5722")
    expect(head.css).toContain('--font-sans:"Rubik"')
    expect(head.fontHref).toContain("family=rubik")
  })
})

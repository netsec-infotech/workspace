import { describe, it, expect } from "vitest"
import {
  brandFontCss,
  brandFontHref,
  brandThemeCss,
  contrast,
  foregroundFor,
  hexToHsl,
  hslToHex,
  isBrandFont,
  isValidHex,
  readableOn,
} from "@/lib/brand-palette"

/**
 * The admin's two colours become every themed role in globals.css; a wrong
 * derivation here would paint unreadable buttons on every install that picks
 * a colour, so the contrast guarantees are pinned down.
 */
describe("brand-palette/hex", () => {
  it("accepts only #rrggbb", () => {
    expect(isValidHex("#6decb9")).toBe(true)
    expect(isValidHex("#6DECB9")).toBe(true)
    expect(isValidHex("6decb9")).toBe(false)
    expect(isValidHex("#fff")).toBe(false)
    expect(isValidHex(null)).toBe(false)
  })

  it("round-trips hsl", () => {
    for (const hex of ["#6decb9", "#11999e", "#3c3c3c", "#ff0000", "#000000", "#ffffff"]) {
      expect(hslToHex(hexToHsl(hex))).toBe(hex)
    }
  })

  it("measures contrast like WCAG", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 1)
    expect(contrast("#ffffff", "#ffffff")).toBe(1)
  })
})

describe("brand-palette/readableOn", () => {
  it("darkens a pale colour until it can carry text on a light page", () => {
    const link = readableOn("#6decb9", "#f4f4f4", 4.5)
    expect(contrast(link, "#f4f4f4")).toBeGreaterThanOrEqual(4.5)
  })

  it("lightens a dark colour for a dark ground", () => {
    const ring = readableOn("#0b3d40", "#162c2f", 3, "lighter")
    expect(contrast(ring, "#162c2f")).toBeGreaterThanOrEqual(3)
  })

  it("picks the text colour with the better worst case across a gradient", () => {
    expect(foregroundFor("#6decb9", "#11999e")).toBe("#1e1e1e")
    expect(foregroundFor("#1a237e", "#0d47a1")).toBe("#ffffff")
  })
})

describe("brand-palette/brandThemeCss", () => {
  it("emits nothing when no colour was chosen, so the build palette stays", () => {
    expect(brandThemeCss({})).toBe("")
    expect(brandThemeCss({ primary: "not-a-colour", secondary: null })).toBe("")
  })

  it("re-points the primary roles and the gradient", () => {
    const css = brandThemeCss({ primary: "#e91e63" })
    expect(css).toContain("html:root{")
    expect(css).toContain("--primary:#e91e63")
    expect(css).toContain("--brand-gradient:linear-gradient(135deg,#e91e63 0%,#11999e 100%)")
    // Dark theme restates the roles it defines itself, so nothing leaks from light.
    expect(css).toContain("html.dark{")
    expect(css).toMatch(/html\.dark\{[^}]*--primary:#e91e63/)
  })

  it("keeps the dark defaults for roles the secondary colour changes in light only", () => {
    const css = brandThemeCss({ secondary: "#7b1fa2" })
    expect(css).toMatch(/html:root\{[^}]*--brand-alt:#7b1fa2/)
    // `--ring` is set for light; dark restates its own default rather than inheriting.
    expect(css).toMatch(/html\.dark\{[^}]*--ring:#6decb9/)
  })

  it("derives text roles that clear AA on their ground", () => {
    const css = brandThemeCss({ primary: "#fff59d", secondary: "#b2dfdb" })
    const link = /--brand-link:(#[0-9a-f]{6})/.exec(css)?.[1]
    expect(link).toBeDefined()
    expect(contrast(link as string, "#f4f4f4")).toBeGreaterThanOrEqual(4.5)
    const onFill = /--primary-foreground:(#[0-9a-f]{6})/.exec(css)?.[1]
    expect(onFill).toBe("#1e1e1e")
  })
})

describe("brand-palette/fonts", () => {
  it("whitelists the slugs and builds the stylesheet URL", () => {
    expect(isBrandFont("inter")).toBe(true)
    expect(isBrandFont("comic-sans")).toBe(false)
    expect(brandFontHref("plus-jakarta-sans")).toBe(
      "https://fonts.bunny.net/css?family=plus-jakarta-sans:400,500,600,700&display=swap"
    )
    expect(brandFontHref("evil);url(x")).toBeNull()
  })

  it("points the UI and body faces at the chosen family", () => {
    const css = brandFontCss("dm-sans")
    expect(css).toContain('--font-sans:"DM Sans"')
    expect(css).toContain('html .marketing-surface,html .auth-surface{--font-body:"DM Sans"}')
    expect(brandFontCss("nope")).toBe("")
  })
})

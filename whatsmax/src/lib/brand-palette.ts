/**
 * Turns the two admin-picked brand colours into the CSS custom properties the
 * theme in globals.css is built on — the port of App\Support\BrandPalette plus
 * the `<style>` override in resources/views/app.blade.php:70-76.
 *
 * Laravel pins the picked colour to a Tailwind 50–950 ramp; this project's
 * theme is a set of named roles instead (primary fill, ring, link text, tinted
 * badges, the gradient, the ink sidebar's accents), so the ramp is replaced by
 * one derived value per role. Text-bearing roles are stepped in lightness until
 * they clear WCAG AA on their ground, because an admin can pick any colour and
 * a pale one must not become unreadable link text.
 *
 * Pure: no database, no env — safe to unit-test and to import from anywhere.
 */

export const HEX_RE = /^#[0-9A-Fa-f]{6}$/

/** A hex string is usable only if it is exactly `#rrggbb` (BrandPalette::isValidHex). */
export function isValidHex(hex: unknown): hex is string {
  return typeof hex === "string" && HEX_RE.test(hex)
}

type Hsl = [h: number, s: number, l: number]

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "")
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ]
}

export function hexToHsl(hex: string): Hsl {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return [0, 0, l]

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h: number
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return [h / 6, s, l]
}

export function hslToHex([h, s, l]: Hsl): string {
  const hue = (p: number, q: number, t: number) => {
    let x = t
    if (x < 0) x += 1
    if (x > 1) x -= 1
    if (x < 1 / 6) return p + (q - p) * 6 * x
    if (x < 1 / 2) return q
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6
    return p
  }
  let r: number, g: number, b: number
  if (s === 0) {
    r = g = b = l
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s
    const p = 2 * l - q
    r = hue(p, q, h + 1 / 3)
    g = hue(p, q, h)
    b = hue(p, q, h - 1 / 3)
  }
  const to = (v: number) =>
    Math.round(Math.min(1, Math.max(0, v)) * 255)
      .toString(16)
      .padStart(2, "0")
  return `#${to(r)}${to(g)}${to(b)}`
}

/** WCAG relative luminance. */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio between two colours, 1–21. */
export function contrast(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/** Same hue and saturation at a fixed lightness (0–1). */
export function atLightness(hex: string, lightness: number, saturationCap = 1): string {
  const [h, s] = hexToHsl(hex)
  return hslToHex([h, Math.min(s, saturationCap), lightness])
}

/**
 * Step a colour darker (or lighter) until it reaches `ratio` against `ground`.
 * Returns the first step that clears it, or the extreme if none does.
 */
export function readableOn(
  hex: string,
  ground: string,
  ratio = 4.5,
  direction: "darker" | "lighter" = "darker"
): string {
  const [h, s, l] = hexToHsl(hex)
  let current = l
  for (let i = 0; i < 50; i++) {
    const candidate = hslToHex([h, s, current])
    if (contrast(candidate, ground) >= ratio) return candidate
    current += direction === "darker" ? -0.02 : 0.02
    if (current <= 0 || current >= 1) break
  }
  return direction === "darker" ? "#111111" : "#ffffff"
}

/** Dark or light text for a fill, whichever contrasts more. */
export function foregroundFor(...fills: string[]): string {
  const dark = "#1e1e1e"
  const light = "#ffffff"
  const worst = (text: string) => Math.min(...fills.map((f) => contrast(text, f)))
  return worst(dark) >= worst(light) ? dark : light
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex)
  return `rgb(${r} ${g} ${b} / ${alpha})`
}

export interface BrandColors {
  primary?: string | null
  secondary?: string | null
}

const LIGHT_PAGE = "#f4f4f4"
const DARK_PAGE = "#162c2f"
const DARK_CARD = "#1f373a"
const INK_PANEL = "#10272a"

/** The `.dark` values in globals.css for every role this module can override. */
const DARK_DEFAULTS: Record<string, string> = {
  "--primary": "#6decb9",
  "--primary-foreground": "#1e1e1e",
  "--secondary": "#245a5d",
  "--secondary-foreground": "#d4eff0",
  "--accent": "#224f43",
  "--accent-foreground": "#f4f4f4",
  "--ring": "#6decb9",
  "--chart-1": "#6decb9",
  "--chart-2": "#15bdc1",
  "--viz-1": "#15bdc1",
  "--sidebar-primary": "#6decb9",
  "--sidebar-primary-foreground": "#1e1e1e",
  "--sidebar-accent": "#224f43",
  "--sidebar-accent-foreground": "#f4f4f4",
  "--sidebar-ring": "#6decb9",
  "--sidebar-rail-accent": "#6decb9",
  "--brand-ink-accent": "#6decb9",
  "--brand-alt": "#11999e",
  "--brand-sky": "#11999e",
  "--brand-link": "#6decb9",
}

function block(selector: string, vars: Record<string, string>): string {
  const body = Object.entries(vars)
    .map(([k, v]) => `${k}:${v}`)
    .join(";")
  return body ? `${selector}{${body}}` : ""
}

/**
 * The stylesheet that re-points the theme at the admin's colours. Returns ""
 * when neither colour is set, so the hand-tuned defaults in globals.css are
 * left alone (same rule as the Blade template: null means "nobody chose").
 */
export function brandThemeCss({ primary, secondary }: BrandColors): string {
  const p = isValidHex(primary) ? primary.toLowerCase() : null
  const s = isValidHex(secondary) ? secondary.toLowerCase() : null
  if (!p && !s) return ""

  const root: Record<string, string> = {}
  const dark: Record<string, string> = {}
  const ink: Record<string, string> = {}

  // The gradient runs primary → secondary; with one colour picked, the other
  // end keeps the build default so the sweep still has two stops.
  const from = p ?? "#6decb9"
  const to = s ?? "#11999e"
  const onFill = foregroundFor(from, to)

  if (p) {
    root["--primary"] = p
    root["--sidebar-primary"] = p
    root["--chart-1"] = p
    root["--brand-ink-accent"] = readableOn(p, INK_PANEL, 4.5, "lighter")
    root["--accent"] = atLightness(p, 0.94)
    root["--sidebar-accent"] = atLightness(p, 0.94)
    root["--logo-tile-from"] = p

    dark["--primary"] = p
    dark["--sidebar-primary"] = p
    dark["--chart-1"] = p
    dark["--ring"] = readableOn(p, DARK_PAGE, 3, "lighter")
    dark["--sidebar-ring"] = dark["--ring"]
    dark["--sidebar-rail-accent"] = dark["--ring"]
    dark["--brand-link"] = readableOn(p, DARK_CARD, 4.5, "lighter")
    dark["--brand-ink-accent"] = root["--brand-ink-accent"]
    dark["--accent"] = atLightness(p, 0.22, 0.4)
    dark["--sidebar-accent"] = dark["--accent"]

    ink["--sidebar-primary"] = p
    ink["--sidebar-accent"] = rgba(p, 0.1)
    ink["--sidebar-ring"] = root["--brand-ink-accent"]
    ink["--sidebar-rail-accent"] = root["--brand-ink-accent"]
  }

  if (s) {
    root["--ring"] = readableOn(s, LIGHT_PAGE, 3)
    root["--sidebar-ring"] = root["--ring"]
    root["--sidebar-rail-accent"] = root["--ring"]
    root["--brand-alt"] = s
    root["--brand-sky"] = s
    root["--chart-2"] = s
    root["--brand-link"] = readableOn(s, LIGHT_PAGE, 4.5)
    root["--secondary"] = atLightness(s, 0.88)
    root["--secondary-foreground"] = readableOn(atLightness(s, 0.22), atLightness(s, 0.88), 4.5)
    root["--accent-foreground"] = root["--secondary-foreground"]
    root["--sidebar-accent-foreground"] = root["--secondary-foreground"]
    root["--viz-1"] = readableOn(s, "#ffffff", 3)
    root["--logo-tile-to"] = s

    dark["--brand-alt"] = s
    dark["--brand-sky"] = s
    dark["--chart-2"] = readableOn(s, DARK_CARD, 3, "lighter")
    dark["--secondary"] = atLightness(s, 0.25, 0.45)
    dark["--secondary-foreground"] = atLightness(s, 0.88)
    dark["--viz-1"] = readableOn(s, DARK_CARD, 3, "lighter")
  }

  root["--primary-foreground"] = onFill
  root["--sidebar-primary-foreground"] = onFill
  dark["--primary-foreground"] = onFill
  dark["--sidebar-primary-foreground"] = onFill
  ink["--sidebar-primary-foreground"] = onFill

  root["--brand-gradient"] = `linear-gradient(135deg,${from} 0%,${to} 100%)`
  root["--brand-gradient-soft"] =
    `linear-gradient(135deg,color-mix(in oklab,${from} 22%,transparent) 0%,color-mix(in oklab,${to} 14%,transparent) 100%)`
  root["--brand-gradient-text"] =
    `linear-gradient(120deg,${readableOn(from, LIGHT_PAGE, 3)} 0%,${readableOn(to, LIGHT_PAGE, 3)} 100%)`
  const darkSweep = `linear-gradient(120deg,${readableOn(from, DARK_PAGE, 3, "lighter")} 0%,${readableOn(to, DARK_PAGE, 3, "lighter")} 100%)`
  dark["--brand-gradient-text"] = darkSweep

  // `html:root` outranks the `.dark` block in globals.css, so every role set
  // above that the dark theme defines for itself must be restated for dark —
  // otherwise picking only one colour would leak light-theme values into it.
  for (const key of Object.keys(root)) {
    if (!(key in dark) && key in DARK_DEFAULTS) dark[key] = DARK_DEFAULTS[key]
  }

  return [
    // `html:root` / `html.dark` outrank the plain `:root` / `.dark` blocks in
    // globals.css whichever stylesheet the browser happens to apply last.
    block("html:root", root),
    block("html.dark", dark),
    block('html .ink-sidebar,html [data-slot="sidebar"][data-mobile="true"]', ink),
    block('html .bg-ink,html .ink-sidebar,html [data-slot="sidebar"][data-mobile="true"]', {
      "--brand-gradient-text": darkSweep,
    }),
  ]
    .filter(Boolean)
    .join("")
}

/**
 * Font whitelist — config('saas.branding.fonts'). The key is the family slug on
 * fonts.bunny.net, the value the CSS family name. Anything not listed here is
 * rejected on save, so a stored slug can be put into the stylesheet URL as-is.
 */
export const BRAND_FONTS: Record<string, string> = {
  "space-grotesk": "Space Grotesk",
  inter: "Inter",
  "dm-sans": "DM Sans",
  "plus-jakarta-sans": "Plus Jakarta Sans",
  figtree: "Figtree",
  manrope: "Manrope",
  outfit: "Outfit",
  poppins: "Poppins",
  montserrat: "Montserrat",
  "work-sans": "Work Sans",
  nunito: "Nunito",
  rubik: "Rubik",
  karla: "Karla",
  mulish: "Mulish",
  raleway: "Raleway",
  lato: "Lato",
  "open-sans": "Open Sans",
  roboto: "Roboto",
  "source-sans-3": "Source Sans 3",
  "ibm-plex-sans": "IBM Plex Sans",
}

export function isBrandFont(slug: unknown): slug is string {
  return typeof slug === "string" && Object.prototype.hasOwnProperty.call(BRAND_FONTS, slug)
}

/** Stylesheet URL for a whitelisted font slug, or null when the slug is not on the list. */
export function brandFontHref(slug: string | null | undefined): string | null {
  if (!isBrandFont(slug)) return null
  return `https://fonts.bunny.net/css?family=${encodeURIComponent(slug)}:400,500,600,700&display=swap`
}

/**
 * CSS that points the body/UI face at the chosen font. The marketing and auth
 * surfaces keep their display serif for headlines; only the body face moves.
 */
export function brandFontCss(slug: string | null | undefined): string {
  if (!isBrandFont(slug)) return ""
  const family = `"${BRAND_FONTS[slug]}"`
  // `html:root` / `html .x` outrank the next/font variable class and the surface
  // rules in globals.css whatever order the two stylesheets load in.
  return (
    `html:root{--font-sans:${family},ui-sans-serif,system-ui,sans-serif;--font-brand:${family}}` +
    `html .marketing-surface,html .auth-surface{--font-body:${family}}`
  )
}

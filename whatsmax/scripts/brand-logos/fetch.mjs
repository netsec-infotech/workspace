/**
 * Downloads every brand mark in `sources.mjs` into `public/brand/logos/` and
 * writes the runtime manifest `src/lib/brand-logos.generated.ts`.
 *
 *   node scripts/brand-logos/fetch.mjs            # only fetch what is missing
 *   node scripts/brand-logos/fetch.mjs --refresh  # re-download everything
 *
 * Only two sources are used, and both grant redistribution:
 *
 *   - gilbarbara/logos (MIT) — https://github.com/gilbarbara/logos
 *   - simple-icons (CC0-1.0) — a devDependency used only here; its monochrome
 *     paths are written out as standalone SVG files so the app never imports
 *     the package at runtime.
 *
 * Artwork is NOT scraped from vendor websites or favicon services. A brand with
 * no mark in either source keeps its label and colour and renders as an initials
 * chip at runtime — see `sources.mjs`.
 */
import { mkdir, readdir, writeFile, unlink } from "node:fs/promises"
import { existsSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { BRAND_SOURCES } from "./sources.mjs"

const ROOT = path.resolve(fileURLToPath(new URL("../../", import.meta.url)))
const OUT_DIR = path.join(ROOT, "public/brand/logos")
const MANIFEST = path.join(ROOT, "src/lib/brand-logos.generated.ts")
const GILBARBARA = "https://raw.githubusercontent.com/gilbarbara/logos/main/logos"
const refresh = process.argv.includes("--refresh")

/** Fetch an SVG from gilbarbara/logos, returning the body only when it is artwork. */
async function grabSvg(url) {
  try {
    const res = await fetch(url, { redirect: "follow" })
    if (!res.ok) return null
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.byteLength < 100) return null
    if (!/<svg[\s>]/i.test(buf.toString("utf8"))) return null
    return { ext: "svg", buf }
  } catch {
    return null
  }
}

/** simple-icons ships one module per icon; build a standalone SVG from its path. */
async function fromSimpleIcons(slug, hex) {
  let si
  try {
    si = await import("simple-icons")
  } catch {
    return null
  }
  const icon = si[`si${slug.charAt(0).toUpperCase()}${slug.slice(1)}`]
  if (!icon) return null
  const fill = `#${icon.hex ?? hex.replace("#", "")}`
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" role="img" aria-label="${icon.title}">` +
    `<title>${icon.title}</title><path fill="${fill}" d="${icon.path}"/></svg>`
  return { ext: "svg", buf: Buffer.from(svg, "utf8") }
}

/**
 * A wordmark is unreadable in a 20px tile, so anything far from square is
 * rejected and the next source is tried. Lockups run 3:1 and wider; the widest
 * real mark kept here (AWS) is 1.67:1.
 */
const MAX_ASPECT = 1.8

function isSquarish(buf) {
  const vb = /viewBox="([\d.\s,-]+)"/i.exec(buf.toString("utf8"))?.[1]
  if (!vb) return true
  const [, , w, h] = vb.trim().split(/[\s,]+/).map(Number)
  if (!w || !h) return true
  return w / h <= MAX_ASPECT && w / h >= 1 / MAX_ASPECT
}

async function resolve(src) {
  if (src.logos) {
    // `<slug>-icon` is gilbarbara's square mark; the bare slug is usually the
    // horizontal lockup, which is only kept when it happens to be square.
    for (const slug of [`${src.logos}-icon`, src.logos]) {
      const hit = await grabSvg(`${GILBARBARA}/${slug}.svg`)
      if (hit && isSquarish(hit.buf)) return { ...hit, from: `gilbarbara/logos:${slug}` }
    }
  }
  if (src.si) {
    const hit = await fromSimpleIcons(src.si, src.hex)
    if (hit) return { ...hit, from: `simple-icons:${src.si}` }
  }
  return null
}

/** Strip the fixed width/height some SVGs carry so the tile can size them. */
function normalizeSvg(buf) {
  let svg = buf.toString("utf8").replace(/<\?xml[^>]*\?>\s*/i, "").trim()
  svg = svg.replace(/<svg([^>]*)>/i, (_m, attrs) => {
    const cleaned = attrs.replace(/\s(width|height)="[^"]*"/gi, "")
    return `<svg${cleaned}>`
  })
  return Buffer.from(svg, "utf8")
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true })
  const existing = existsSync(OUT_DIR) ? await readdir(OUT_DIR) : []
  const manifest = {}
  const missing = []

  for (const [key, src] of Object.entries(BRAND_SOURCES)) {
    // A brand with no licensed source never gets a file; drop any artwork a
    // previous run of the old scraping fetcher may have left behind.
    if (!src.logos && !src.si) {
      for (const stale of existing.filter((f) => f.startsWith(`${key}.`))) {
        await unlink(path.join(OUT_DIR, stale))
      }
      missing.push(key)
      manifest[key] = { label: src.label, hex: src.hex }
      continue
    }
    const kept = existing.find((f) => f.startsWith(`${key}.`))
    if (kept && !refresh) {
      manifest[key] = { label: src.label, hex: src.hex, file: `/brand/logos/${kept}` }
      continue
    }
    const hit = await resolve(src)
    if (!hit) {
      missing.push(key)
      manifest[key] = { label: src.label, hex: src.hex }
      console.log(`  ✗ ${key} — no artwork, initials fallback`)
      continue
    }
    for (const stale of existing.filter((f) => f.startsWith(`${key}.`))) {
      await unlink(path.join(OUT_DIR, stale))
    }
    const body = hit.ext === "svg" ? normalizeSvg(hit.buf) : hit.buf
    await writeFile(path.join(OUT_DIR, `${key}.${hit.ext}`), body)
    manifest[key] = { label: src.label, hex: src.hex, file: `/brand/logos/${key}.${hit.ext}` }
    console.log(`  ✓ ${key} — ${hit.from}`)
  }

  const entries = Object.entries(manifest)
    .map(([key, v]) => {
      const file = v.file ? `, file: ${JSON.stringify(v.file)}` : ""
      return `  ${/^[a-z_][a-z0-9_]*$/i.test(key) ? key : JSON.stringify(key)}: { label: ${JSON.stringify(v.label)}, hex: ${JSON.stringify(v.hex)}${file} },`
    })
    .join("\n")

  const out = `/**
 * GENERATED by \`node scripts/brand-logos/fetch.mjs\` — do not edit by hand.
 *
 * Brand key -> official artwork in \`public/brand/logos\` plus the brand colour
 * used for the initials fallback when a brand has no mark. Edit
 * \`scripts/brand-logos/sources.mjs\` and re-run the script instead.
 */

export type BrandLogoEntry = {
  /** Display name of the brand, as the vendor writes it. */
  label: string
  /** Official brand colour — tints the fallback chip and the hover ring. */
  hex: string
  /** Public path of the downloaded mark; absent when no artwork was found. */
  file?: string
}

export const BRAND_LOGOS: Record<string, BrandLogoEntry> = {
${entries}
}
`
  await writeFile(MANIFEST, out)
  console.log(`\n${Object.keys(manifest).length} brands, ${missing.length} without artwork: ${missing.join(", ") || "none"}`)
}

await main()

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { ImageResponse } from "next/og"
import { markSvgMarkup } from "@/components/brand/mark-paths"
import { env } from "@/lib/env"
import { getBranding } from "@/lib/branding"

// Rendered per request rather than at build time: the name, tagline and the two
// brand colours come from Admin → Settings, and a prerendered card would freeze
// whatever they were when the app was built.
export const dynamic = "force-dynamic"

export const alt = env.appName
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

/**
 * Default share card: the brand mark on the palette page ground, with the
 * brand gradient as the closing rule. Route segments that want their own card
 * add their own opengraph-image; this one backstops the rest of the site.
 *
 * The mark is embedded as a data URI rather than JSX because the renderer here
 * is satori, which draws SVG documents but not arbitrary SVG elements.
 */
// The stroke is left at its default white, the one the mark uses everywhere
// else, rather than being picked for contrast against the admin's two colours.
const markDataUri = (tile: string, tileTo: string) =>
  `data:image/svg+xml;base64,${Buffer.from(markSvgMarkup({ tile, tileTo })).toString("base64")}`

/** satori can fetch a raster logo but not reliably an SVG/ICO one. */
function rasterLogo(url: string | null): string | null {
  if (!url || !/\.(png|jpe?g|webp)(\?.*)?$/i.test(url)) return null
  return /^https?:\/\//i.test(url) ? url : new URL(url, env.appUrl).toString()
}

// The display face, vendored under _fonts because the renderer needs the file
// itself and next/font only produces stylesheet-side CSS. `next start` runs from
// the project root, so the vendored files are on disk at request time too.
const font = (weight: "Regular" | "Bold") =>
  readFileSync(join(process.cwd(), "src/app/_fonts", `Outfit-${weight}.ttf`))

export default async function OpengraphImage() {
  const branding = await getBranding()
  const from = branding.primaryColor ?? "#6decb9"
  const to = branding.secondaryColor ?? "#11999e"
  const logo = rasterLogo(branding.logoUrl)

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          backgroundColor: "#f4f4f4",
          padding: "0 96px",
          color: "#3c3c3c",
          fontFamily: "Outfit",
        }}
      >
        {logo ? (
          <img src={logo} height={120} alt="" style={{ objectFit: "contain", maxWidth: 520 }} />
        ) : (
          <img src={markDataUri(from, to)} width={168} height={168} alt="" />
        )}
        <div style={{ marginTop: 44, fontSize: 76, fontWeight: 700, letterSpacing: -2 }}>
          {branding.appName}
        </div>
        <div style={{ marginTop: 20, fontSize: 34, color: "#5f5f5f" }}>{branding.tagline}</div>
        <div
          style={{
            marginTop: 56,
            width: 220,
            height: 10,
            borderRadius: 9999,
            backgroundImage: `linear-gradient(90deg, ${from}, ${to})`,
          }}
        />
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Outfit", data: font("Regular"), weight: 400, style: "normal" },
        { name: "Outfit", data: font("Bold"), weight: 700, style: "normal" },
      ],
    }
  )
}

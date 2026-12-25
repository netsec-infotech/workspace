import type { MetadataRoute } from "next"
import { getBranding } from "@/lib/branding"

// Name, description and theme colour follow Admin → Settings → General, so the
// manifest is rendered per request instead of being frozen at build time.
export const dynamic = "force-dynamic"

/**
 * Web app manifest. The icons are the brand mark on its rounded gradient tile;
 * `maskable` is the full-bleed variant with the glyph pulled into the safe
 * zone, because Android crops the icon to its launcher shape. Colours are the
 * palette page background and the primary mint (see /.branding).
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const branding = await getBranding()
  return {
    name: branding.appName,
    short_name: branding.appName,
    description: branding.tagline,
    start_url: "/app",
    display: "standalone",
    background_color: "#f4f4f4",
    theme_color: branding.primaryColor ?? "#6decb9",
    icons: [
      { src: "/brand/whatsmax-mark-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/whatsmax-mark-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/brand/whatsmax-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  }
}

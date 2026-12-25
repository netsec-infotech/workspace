import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { isLandingEnabled } from "@/modules/marketing/landing-service"

/**
 * XML sitemap — port of the `sitemap` route in routes/web.php.
 *
 * When the marketing landing page is switched off in admin settings, only the
 * auth entry points are advertised; every published CMS page is always listed.
 * Both lookups tolerate a missing table so a pre-install crawl still gets a
 * valid document rather than a 500.
 */

export const dynamic = "force-dynamic"

function xmlEsc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
}

export async function GET(): Promise<Response> {
  const base = (env.appUrl || "http://localhost:3000").replace(/\/$/, "")

  // The same switch the Site content editor writes (and the legacy blob it
  // falls back to), so the sitemap and the pages can never disagree.
  const landingEnabled = await isLandingEnabled()

  const paths = landingEnabled
    ? [
        "/",
        "/pricing",
        "/faq",
        "/use-cases",
        "/about",
        "/integrations",
        "/contact",
        "/login",
        "/register",
      ]
    : ["/login", "/register"]

  const urls = paths.map((p) => `${base}${p === "/" ? "" : p}` || base)

  try {
    const pages = await prisma.cmsPage.findMany({
      where: { published: true },
      select: { slug: true },
    })
    for (const page of pages) urls.push(`${base}/p/${page.slug}`)
  } catch {
    /* table may not exist yet */
  }

  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    urls.map((u) => `<url><loc>${xmlEsc(u)}</loc></url>`).join("") +
    "</urlset>"

  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  })
}

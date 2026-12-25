import { env } from "@/lib/env"

/** robots.txt — port of the `robots` route in routes/web.php. */

export const dynamic = "force-dynamic"

export function GET(): Response {
  const base = (env.appUrl || "http://localhost:3000").replace(/\/$/, "")
  const body = [
    "User-agent: *",
    "Disallow: /admin/",
    "Disallow: /app/",
    `Sitemap: ${base}/sitemap.xml`,
  ].join("\n")

  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  })
}

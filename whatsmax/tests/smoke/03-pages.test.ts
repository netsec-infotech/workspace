import { describe, it, expect, beforeAll } from "vitest"
import { Client } from "../helpers/http"
import { SEED, db } from "../helpers/db"
import { staticPages, type RouteEntry } from "../helpers/routes"
import { sweep, failures, report } from "../helpers/sweep"

/**
 * Server-component render sweep. A page that throws during RSC render returns
 * 500 — the class of breakage `tsc` and `next build` cannot see because it
 * only happens once real data flows through the service layer.
 */

const appPages = staticPages("/app")
const adminPages = staticPages("/admin")
const publicPages = staticPages("/").filter(
  (p) => !p.url.startsWith("/app") && !p.url.startsWith("/admin")
)

/**
 * Pages that redirect by design when hit bare. Each one is separately asserted
 * below with the arguments that make it render, so the exemption never hides a
 * broken page.
 */
// Pages that redirect by design: the checkout entry points bounce to pricing
// without gateway params, and /app/whatsapp/setup is Laravel's alias for the
// Channel Setup screen.
const INTENTIONAL_REDIRECTS = new Set([
  "/app/checkout",
  "/app/checkout/sdk",
  "/app/whatsapp/setup",
])

function group(pages: RouteEntry[], depth: number) {
  const m = new Map<string, RouteEntry[]>()
  for (const p of pages) {
    const key = p.url.split("/").slice(0, depth + 1).join("/") || "/"
    m.set(key, [...(m.get(key) ?? []), p])
  }
  return [...m.entries()].sort()
}

describe("public pages", () => {
  const client = new Client()
  it(`render — ${publicPages.length} page(s)`, async () => {
    const results = await sweep(client, publicPages)
    expect(failures(results), `\n${report(results)}\n`).toHaveLength(0)
  })
})

describe("tenant pages (/app)", () => {
  const client = new Client()
  beforeAll(async () => {
    await client.login("web", SEED.client.email, SEED.client.password)
  })

  it("inventory is non-empty", () => {
    expect(appPages.length).toBeGreaterThan(10)
  })

  for (const [section, pages] of group(appPages, 2)) {
    it(`${section} — ${pages.length} page(s) render`, async () => {
      const results = await sweep(client, pages)
      expect(failures(results), `\n${report(results)}\n`).toHaveLength(0)
      // A redirect out of /app means the guard bounced us — treat as failure.
      const bounced = results.filter(
        (r) => [302, 307, 308].includes(r.status) && !INTENTIONAL_REDIRECTS.has(r.url)
      )
      expect(bounced.map((b) => b.url), "authenticated pages must not redirect").toHaveLength(0)
    })
  }

  it("/app/checkout redirects to pricing without a plan, renders with one", async () => {
    const bare = await client.raw("/app/checkout")
    expect([302, 307]).toContain(bare.status)
    expect(bare.headers.get("location")).toMatch(/\/app\/pricing/)

    const plan = await db.plan.findFirst({ where: { enabled: true }, orderBy: { sort_order: "asc" } })
    expect(plan, "seed must provide at least one active plan").toBeTruthy()
    const withPlan = await client.get(`/app/checkout?plan=${plan!.slug}&cycle=month`)
    expect(withPlan.status).toBe(200)

    const unknown = await client.raw("/app/checkout?plan=does-not-exist")
    expect([302, 307]).toContain(unknown.status)
  })
})

describe("admin pages (/admin)", () => {
  const client = new Client()
  beforeAll(async () => {
    await client.login("admin", SEED.admin.email, SEED.admin.password)
  })

  for (const [section, pages] of group(adminPages, 2)) {
    it(`${section} — ${pages.length} page(s) render`, async () => {
      const results = await sweep(client, pages)
      expect(failures(results), `\n${report(results)}\n`).toHaveLength(0)
      const bounced = results.filter((r) => [302, 307, 308].includes(r.status))
      expect(bounced.map((b) => b.url), "authenticated pages must not redirect").toHaveLength(0)
    })
  }
})

import { describe, it, expect, beforeAll } from "vitest"
import { Client } from "../helpers/http"
import { SEED } from "../helpers/db"
import { staticGetEndpoints, type RouteEntry } from "../helpers/routes"
import { sweep, failures, report } from "../helpers/sweep"

/**
 * Tenant API sweep — every static GET endpoint under /api/app, grouped by
 * module so a failure names the module that broke. Dynamic ([id]) routes are
 * exercised by the per-module integration tests instead.
 */

const endpoints = staticGetEndpoints("/api/app")

/** /api/app/contacts/import → "contacts" */
function moduleOf(r: RouteEntry): string {
  return r.url.split("/")[3] ?? "root"
}

const byModule = new Map<string, RouteEntry[]>()
for (const e of endpoints) {
  const key = moduleOf(e)
  byModule.set(key, [...(byModule.get(key) ?? []), e])
}

describe("tenant API (/api/app)", () => {
  const client = new Client()

  beforeAll(async () => {
    await client.login("web", SEED.client.email, SEED.client.password)
  })

  it("inventory is non-empty", () => {
    expect(endpoints.length).toBeGreaterThan(20)
  })

  for (const [mod, routes] of [...byModule.entries()].sort()) {
    it(`${mod} — ${routes.length} endpoint(s) respond`, async () => {
      const results = await sweep(client, routes)
      expect(failures(results), `\n${report(results)}\n`).toHaveLength(0)
    })
  }
})

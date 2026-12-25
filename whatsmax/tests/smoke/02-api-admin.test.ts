import { describe, it, expect, beforeAll } from "vitest"
import { Client } from "../helpers/http"
import { SEED } from "../helpers/db"
import { staticGetEndpoints, type RouteEntry } from "../helpers/routes"
import { sweep, failures, report } from "../helpers/sweep"

/** Admin API sweep — every static GET endpoint under /api/admin, by module. */

const endpoints = staticGetEndpoints("/api/admin")

function moduleOf(r: RouteEntry): string {
  return r.url.split("/")[3] ?? "root"
}

const byModule = new Map<string, RouteEntry[]>()
for (const e of endpoints) {
  const key = moduleOf(e)
  byModule.set(key, [...(byModule.get(key) ?? []), e])
}

describe("admin API (/api/admin)", () => {
  const client = new Client()

  beforeAll(async () => {
    await client.login("admin", SEED.admin.email, SEED.admin.password)
  })

  it("inventory is non-empty", () => {
    expect(endpoints.length).toBeGreaterThan(15)
  })

  for (const [mod, routes] of [...byModule.entries()].sort()) {
    it(`${mod} — ${routes.length} endpoint(s) respond`, async () => {
      const results = await sweep(client, routes)
      expect(failures(results), `\n${report(results)}\n`).toHaveLength(0)
    })
  }
})

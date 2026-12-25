import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"

/**
 * Non-numeric values in a numeric route segment must produce a clean 404.
 *
 * Before `numericParam()` these reached Prisma as NaN and surfaced as logged
 * 500s — every bot probing `/api/app/leads/abc` filled the error log and told
 * the caller the server was broken rather than that the row does not exist.
 */

let t: TestTenant

beforeAll(async () => {
  t = await createTenant("params")
}, 60_000)

afterAll(async () => {
  await t?.destroy()
})

/** [method, path] pairs covering one endpoint per module family. */
const CASES: Array<[string, string]> = [
  ["DELETE", "/api/app/leads/abc"],
  ["POST", "/api/app/leads/abc/push"],
  ["GET", "/api/app/social/posts/abc"],
  ["POST", "/api/app/social/posts/abc/cancel"],
  ["POST", "/api/app/social/posts/abc/publish"],
  ["DELETE", "/api/app/social/accounts/abc"],
  ["DELETE", "/api/app/api-tokens/abc"],
  ["GET", "/api/app/support/abc"],
  ["POST", "/api/app/support/abc/close"],
  ["GET", "/api/app/webhooks/abc/deliveries"],
  ["DELETE", "/api/app/team/invitations/abc"],
  ["PUT", "/api/app/labels/abc"],
  ["DELETE", "/api/app/labels/abc"],
  ["PUT", "/api/app/segments/abc"],
  ["DELETE", "/api/app/canned-replies/abc"],
  ["DELETE", "/api/app/channel-accounts/abc"],
  ["PUT", "/api/app/whatsapp/widgets/abc"],
  ["DELETE", "/api/app/whatsapp/auto-replies/abc"],
  ["GET", "/api/app/ecommerce/orders/abc"],
  ["DELETE", "/api/app/sms-providers/abc"],
]

describe("numeric route params", () => {
  for (const [method, path] of CASES) {
    it(`${method} ${path} → 404, not 500`, async () => {
      const res = await t.client.request(path, { method })
      expect(res.status, `${method} ${path} returned ${res.status}: ${res.text.slice(0, 120)}`).toBe(404)
    })
  }

  it("also rejects negative, zero and float ids", async () => {
    for (const id of ["-1", "0", "1.5", "1e9999", "%20"]) {
      const res = await t.client.request(`/api/app/support/${id}`, { method: "GET" })
      expect([404], `id ${id} returned ${res.status}`).toContain(res.status)
    }
  })

  it("still resolves a well-formed id that simply does not exist", async () => {
    const res = await t.client.get("/api/app/support/999999999")
    expect(res.status).toBe(404)
  })
})

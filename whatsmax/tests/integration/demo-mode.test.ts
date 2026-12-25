import { describe, it, expect } from "vitest"
import { Client } from "../helpers/http"

/**
 * Demo mode end-to-end (APP_DEMO_MODE=true).
 *
 * The rest of the integration suite runs against the ordinary dev server, which
 * has demo mode off, so this file only runs when a second server is started with
 * the flag on and its URL passed in:
 *
 *   APP_DEMO_MODE=true npx next dev -p 3100
 *   DEMO_BASE_URL=http://127.0.0.1:3100 npx vitest run tests/integration/demo-mode.test.ts
 *
 * What it guards: a public demo must block every write and must never serve a
 * real customer's phone number, email or message text.
 */
const BASE = process.env.DEMO_BASE_URL
const EMAIL = process.env.CLIENT_SEED_EMAIL || "client@spagreen.net"
const PASS = process.env.CLIENT_SEED_PASSWORD || "12345678"

/** Phone-like runs and emails that survived masking (a mask always has a dot). */
function leaks(text: string): string[] {
  // uuids and ISO timestamps carry long digit runs of their own — drop them
  // before scanning so they can't be read as phone numbers.
  const scrubbed = text
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<uuid>")
    .replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g, "<ts>")
  const hits = [
    ...(scrubbed.match(/\+?\d[\d\s\-().]{6,}\d/g) ?? []),
    ...(scrubbed.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) ?? []),
  ]
  return hits.filter(
    (v) =>
      !v.includes("•") &&
      // Staff accounts: Laravel masks contacts, not the signed-in team.
      !v.endsWith("@spagreen.net")
  )
}

describe.runIf(BASE)("demo mode", () => {
  it("blocks writes with a 403 the front-end can key on", async () => {
    const c = new Client(BASE)
    await c.login("web", EMAIL, PASS)

    const res = await c.post<{ code?: string }>("/api/app/tags", { name: "demo-write" })
    expect(res.status).toBe(403)
    expect(res.body.code).toBe("demo_mode")
  }, 60000)

  it("masks contact PII everywhere the app API serves it", async () => {
    const c = new Client(BASE)
    await c.login("web", EMAIL, PASS)

    const inbox = await c.get<{ data: { uuid: string }[] }>("/api/app/inbox")
    const contacts = await c.get<{ data: { uuid: string }[] }>("/api/app/contacts?perPage=20")

    const paths = [
      "/api/app/contacts?perPage=20",
      "/api/app/inbox",
      "/api/app/search?q=a",
      ...(inbox.body.data ?? [])
        .slice(0, 3)
        .flatMap((c2) => [`/api/app/inbox/${c2.uuid}`, `/api/app/inbox/${c2.uuid}/messages`]),
      ...(contacts.body.data ?? []).slice(0, 3).map((ct) => `/api/app/contacts/${ct.uuid}`),
    ]

    const found: Record<string, string[]> = {}
    for (const path of paths) {
      const text = await (await c.raw(path)).text()
      const bad = leaks(text)
      if (bad.length) found[path] = [...new Set(bad)]
    }
    expect(found).toEqual({})
  }, 120000)

  it("shows the demo banner in the app shell", async () => {
    const c = new Client(BASE)
    await c.login("web", EMAIL, PASS)
    const html = await (await c.raw("/app/contacts")).text()
    expect(html).toContain("Demo mode: changes are disabled.")
  }, 60000)
})

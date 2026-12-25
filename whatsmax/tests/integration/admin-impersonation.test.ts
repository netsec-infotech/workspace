import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { Client } from "../helpers/http"
import { db, uniq, SEED } from "../helpers/db"

/**
 * Impersonation lifecycle — ClientController@impersonate → client app with the
 * amber banner → ImpersonationController@stop ("Return to admin").
 *
 * Auth.js holds one JWT, so signing in as the client replaces the admin's
 * session; the encrypted `wm_impersonation` cookie is what lets the admin get
 * it back. The test drives the real flow through one cookie jar, exactly as a
 * browser would.
 */

let tenant: TestTenant
let clientId: number
let admin: Client

/** Exchange a one-time token through the real Auth.js credentials callback. */
async function loginWithToken(client: Client, provider: "web" | "admin", token: string) {
  const csrf = await client.get<{ csrfToken: string }>("/api/auth/csrf")
  const res = await client.raw(`/api/auth/callback/${provider}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ csrfToken: csrf.body.csrfToken, token, callbackUrl: client.baseUrl, json: "true" }).toString(),
  })
  const location = res.headers.get("location") ?? ""
  expect(location, "token sign-in must not error").not.toMatch(/error=/i)
}

beforeAll(async () => {
  tenant = await createTenant("impersonated")
  const client = await db.client.create({ data: { name: uniq("Acme"), status: "active" } })
  clientId = client.id
  await db.user.update({ where: { id: tenant.userId }, data: { client_id: clientId } })
  admin = new Client()
  await admin.login("admin", SEED.admin.email, SEED.admin.password)
}, 60_000)

afterAll(async () => {
  await db.auditLog.deleteMany({ where: { action: { in: ["impersonation.started", "impersonation.ended"] }, auditable_id: tenant.userId } })
  await db.user.update({ where: { id: tenant.userId }, data: { client_id: null } })
  await db.client.delete({ where: { id: clientId } }).catch(() => null)
  await tenant.destroy()
})

describe("impersonation lifecycle", () => {
  let token: string

  it("mints a one-time token, sets the marker cookie and audits impersonation.started", async () => {
    const res = await admin.post<{ token: string; redirect: string }>(`/api/admin/clients/${clientId}/impersonate`)
    expect(res.status, res.text).toBe(200)
    // randomToken() is url-safe base64, not hex (same helper as magic links).
    expect(res.body.token).toMatch(/^[A-Za-z0-9_-]{32,}$/)
    expect(res.body.redirect).toBe("/app")
    expect(admin.cookieHeader).toContain("wm_impersonation=")
    token = res.body.token

    const row = await db.auditLog.findFirst({
      where: { action: "impersonation.started", auditable_type: "User", auditable_id: tenant.userId },
      orderBy: { id: "desc" },
    })
    expect(row).toBeTruthy()
    expect((row!.meta as { client_id?: number })?.client_id).toBe(clientId)
  })

  it("refuses a second impersonation while the hand-off is in flight", async () => {
    const res = await admin.post<{ message: string }>(`/api/admin/clients/${clientId}/impersonate`)
    expect(res.status).toBe(409)
    expect(res.body.message).toMatch(/already impersonating/i)
  })

  it("signs the browser in as the client's user with that token", async () => {
    await loginWithToken(admin, "web", token)
    const session = await admin.get<{ user?: { guard?: string; uid?: number } }>("/api/auth/session")
    expect(session.body.user?.guard).toBe("web")
    expect(session.body.user?.uid).toBe(tenant.userId)
    // The token is single use.
    const link = await db.magicLink.findUnique({ where: { token } })
    expect(link?.used_at).toBeTruthy()
  })

  it("shows the impersonation banner in the client app", async () => {
    const res = await admin.raw("/app")
    const html = await res.text()
    expect(res.status, html.slice(0, 200)).toBe(200)
    expect(html).toContain("Return to Admin")
  })

  it("returns to admin: restores the admin session, clears the marker, audits impersonation.ended", async () => {
    const stop = await admin.post<{ impersonating: boolean; token?: string; redirect: string }>("/api/admin/impersonation/stop")
    expect(stop.status, stop.text).toBe(200)
    expect(stop.body.impersonating).toBe(true)
    expect(stop.body.token).toMatch(/^[A-Za-z0-9_-]{32,}$/)
    expect(stop.body.redirect).toBe("/admin/clients")
    expect(admin.cookieHeader).not.toContain("wm_impersonation=")

    await loginWithToken(admin, "admin", stop.body.token!)
    const session = await admin.get<{ user?: { guard?: string } }>("/api/auth/session")
    expect(session.body.user?.guard).toBe("admin")
    expect((await admin.get("/api/admin/clients")).status).toBe(200)

    const ended = await db.auditLog.findFirst({ where: { action: "impersonation.ended" }, orderBy: { id: "desc" } })
    expect(ended).toBeTruthy()
    expect((ended!.meta as { client_id?: number })?.client_id).toBe(clientId)
  })

  it("does nothing for an ordinary client session and never grants admin access", async () => {
    const res = await tenant.client.post<{ impersonating: boolean; redirect: string }>("/api/admin/impersonation/stop")
    expect(res.status).toBe(200)
    expect(res.body.impersonating).toBe(false)
    expect(res.body).not.toHaveProperty("token")
    expect((await tenant.client.get("/api/admin/clients")).status).toBe(401)
  })

  it("rejects an admin return token on the web provider", async () => {
    const link = await db.magicLink.create({
      data: {
        email: "impersonation-return:admin:1",
        token: uniq("t").padEnd(64, "0").slice(0, 64),
        expires_at: new Date(Date.now() + 60_000),
      },
    })
    try {
      const anon = new Client()
      const csrf = await anon.get<{ csrfToken: string }>("/api/auth/csrf")
      await anon.raw("/api/auth/callback/web", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ csrfToken: csrf.body.csrfToken, token: link.token, callbackUrl: anon.baseUrl, json: "true" }).toString(),
      })
      expect(anon.hasSession()).toBe(false)
    } finally {
      await db.magicLink.delete({ where: { id: link.id } })
    }
  })
})

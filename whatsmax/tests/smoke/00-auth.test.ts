import { describe, it, expect, beforeAll } from "vitest"
import { Client, serverUp } from "../helpers/http"
import { SEED } from "../helpers/db"

/**
 * Harness sanity + the auth surface itself: the dual-guard sign-in, guard
 * isolation (a web session must not unlock /api/admin and vice-versa), and
 * the unauthenticated 401/redirect contract from src/proxy.ts.
 */
describe("auth surface", () => {
  let up = false
  beforeAll(async () => {
    up = await serverUp()
  })

  it("server is reachable", () => {
    expect(up, "start the app first: `npx next start -p 3100` with TEST_BASE_URL set").toBe(true)
  })

  it("rejects anonymous access to /api/app", async () => {
    const res = await new Client().get("/api/app/contacts")
    expect(res.status).toBe(401)
  })

  it("rejects anonymous access to /api/admin", async () => {
    const res = await new Client().get("/api/admin/clients")
    expect(res.status).toBe(401)
  })

  it("redirects anonymous /app page requests to /login", async () => {
    const res = await new Client().raw("/app/dashboard")
    expect([302, 307]).toContain(res.status)
    expect(res.headers.get("location")).toMatch(/\/login/)
  })

  it("redirects anonymous /admin page requests to the unified /login", async () => {
    const res = await new Client().raw("/admin/dashboard")
    expect([302, 307]).toContain(res.status)
    const location = res.headers.get("location") ?? ""
    expect(location).toMatch(/\/login\?/)
    expect(new URL(location, "http://localhost").searchParams.get("callbackUrl")).toBe(
      "/admin/dashboard"
    )
  })

  it("redirects the retired /admin/login to /login", async () => {
    const res = await new Client().raw("/admin/login")
    expect([302, 307]).toContain(res.status)
    expect(new URL(res.headers.get("location") ?? "", "http://localhost").pathname).toBe("/login")
  })

  it("signs in a tenant user through the web guard", async () => {
    const client = new Client()
    await client.login("web", SEED.client.email, SEED.client.password)
    expect(client.hasSession()).toBe(true)
    const res = await client.get("/api/app/contacts")
    expect(res.status).toBe(200)
  })

  it("signs in a super-admin through the admin guard", async () => {
    const client = new Client()
    await client.login("admin", SEED.admin.email, SEED.admin.password)
    const res = await client.get("/api/admin/clients")
    expect(res.status).toBe(200)
  })

  it("signs a super-admin in through the unified web provider (single login page)", async () => {
    // What /login — and the demo one-click card — posts: admin credentials go
    // to the `web` provider, which tries the admin table first.
    const client = new Client()
    await client.login("web", SEED.admin.email, SEED.admin.password)
    const res = await client.get("/api/admin/clients")
    expect(res.status).toBe(200)
  })

  it("rejects a bad password", async () => {
    const client = new Client()
    await expect(client.login("web", SEED.client.email, "wrong-password")).rejects.toThrow()
  })

  it("keeps guards isolated: a web session cannot reach /api/admin", async () => {
    const client = new Client()
    await client.login("web", SEED.client.email, SEED.client.password)
    const res = await client.get("/api/admin/clients")
    expect(res.status).toBe(401)
  })

  it("keeps guards isolated: an admin session cannot reach /api/app", async () => {
    const client = new Client()
    await client.login("admin", SEED.admin.email, SEED.admin.password)
    const res = await client.get("/api/app/contacts")
    expect(res.status).toBe(401)
  })
})

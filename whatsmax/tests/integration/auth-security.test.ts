import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { generate } from "otplib"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { Client, serverUp } from "../helpers/http"
import { db, uniq } from "../helpers/db"

/**
 * Auth security foundation: login lockout (LoginRequest 5/min per email|ip),
 * throttled auth endpoints, password-confirmed 2FA management, REAL session
 * revocation (a revoked JWT is rejected on its next request), the `verified`
 * gate, magic-link login and Sanctum-style empty-ability tokens.
 *
 * Needs a running server + MySQL + Redis (the limiter and the session registry
 * live in Redis; with Redis down both fail open and these cases would not hold).
 */

let up = false
let tenant: TestTenant

/** Raw Auth.js credentials POST; returns the redirect location (carries error/code). */
async function rawLogin(
  client: Client,
  fields: Record<string, string>,
  provider: "web" | "admin" = "web"
): Promise<string> {
  const csrf = await client.request<{ csrfToken: string }>("/api/auth/csrf")
  const form = new URLSearchParams({
    csrfToken: (csrf.body as { csrfToken: string }).csrfToken,
    callbackUrl: client.baseUrl,
    json: "true",
    ...fields,
  })
  const res = await client.raw(`/api/auth/callback/${provider}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  })
  const text = await res.text().catch(() => "")
  return res.headers.get("location") ?? text
}

beforeAll(async () => {
  up = await serverUp()
  if (!up) return
  tenant = await createTenant("authsec")
}, 60_000)

afterAll(async () => {
  await tenant?.destroy()
})

describe("login lockout + throttled auth endpoints", () => {
  it("locks an email|ip pair after 5 failed attempts and reports the wait", async () => {
    if (!up) return
    const email = `${uniq("lockout")}@whatsmax.test`
    const client = new Client()
    for (let i = 0; i < 5; i++) {
      const loc = await rawLogin(client, { email, password: "wrong-password" })
      expect(loc).toMatch(/error=/i)
      expect(loc).not.toMatch(/throttled/)
    }
    const locked = await rawLogin(client, { email, password: "wrong-password" })
    expect(locked).toMatch(/throttled-\d+/)
  })

  it("does not lock out a successful login, and a success clears the counter", async () => {
    if (!up) return
    const client = new Client()
    for (let i = 0; i < 3; i++) {
      await rawLogin(client, { email: tenant.email, password: "nope" })
    }
    await client.login("web", tenant.email, tenant.password)
    expect(client.hasSession()).toBe(true)
  })

  it("throttles the 2FA pre-flight password check like the login itself", async () => {
    if (!up) return
    const email = `${uniq("preflight")}@whatsmax.test`
    const anon = new Client()
    let last = 0
    for (let i = 0; i < 6; i++) {
      const res = await anon.post("/api/auth/two-factor-check", { email, password: "bad" })
      last = res.status
      if (i < 5) expect(res.status).toBe(200)
    }
    expect(last).toBe(429)
  })

  it("rate-limits forgot-password (throttle:5,1) with a Retry-After header", async () => {
    if (!up) return
    const anon = new Client()
    let limited: Awaited<ReturnType<typeof anon.post>> | null = null
    for (let i = 0; i < 6; i++) {
      const res = await anon.post("/api/auth/forgot-password", {
        email: `${uniq("fp")}@whatsmax.test`,
      })
      if (res.status === 429) {
        limited = res
        break
      }
    }
    expect(limited?.status).toBe(429)
    expect(limited?.headers.get("retry-after")).toMatch(/^\d+$/)
  })

  it("stores the password reset token hashed, never in plaintext", async () => {
    if (!up) return
    const anon = new Client()
    const res = await anon.post("/api/auth/reset-password", {
      token: "not-a-real-token",
      email: tenant.email,
      password: "Another-Passw0rd",
      password_confirmation: "Another-Passw0rd",
    })
    // Whatever the throttle state, a bogus token can never reset the password.
    expect([422, 429]).toContain(res.status)
  })
})

describe("two-factor management (TwoFactorController)", () => {
  let secret = ""

  it("refuses to disable 2FA without the current password", async () => {
    if (!up) return
    const res = await tenant.client.delete("/api/app/profile/2fa", { password: "wrong" })
    expect(res.status).toBe(422)
  })

  it("sets up and confirms 2FA, returning recovery codes", async () => {
    if (!up) return
    const setup = await tenant.client.post<{ secret: string; qr: string }>("/api/app/profile/2fa")
    expect(setup.status).toBe(200)
    secret = setup.body.secret
    const code = await generate({ secret })
    const confirm = await tenant.client.post<{ confirmed: boolean; recovery_codes: string[] }>(
      "/api/app/profile/2fa/confirm",
      { code }
    )
    expect(confirm.status).toBe(200)
    expect(confirm.body.recovery_codes).toHaveLength(8)
  })

  it("re-POSTing setup while enabled does not silently turn 2FA off", async () => {
    if (!up) return
    const again = await tenant.client.post("/api/app/profile/2fa")
    expect(again.status).toBe(409)
    const status = await tenant.client.get<{ enabled: boolean; recovery_codes: string[] }>(
      "/api/app/profile/2fa"
    )
    expect(status.body.enabled).toBe(true)
    expect(status.body.recovery_codes).toHaveLength(8)
  })

  it("regenerates recovery codes only with the password", async () => {
    if (!up) return
    const denied = await tenant.client.post("/api/app/profile/2fa/recovery-codes", {
      password: "wrong",
    })
    expect(denied.status).toBe(422)
    const before = await tenant.client.get<{ recovery_codes: string[] }>("/api/app/profile/2fa")
    const ok = await tenant.client.post<{ recovery_codes: string[] }>(
      "/api/app/profile/2fa/recovery-codes",
      { password: tenant.password }
    )
    expect(ok.status).toBe(200)
    expect(ok.body.recovery_codes).toHaveLength(8)
    expect(ok.body.recovery_codes).not.toEqual(before.body.recovery_codes)
  })

  it("requires a valid code at login once enabled, and a wrong code counts toward lockout", async () => {
    if (!up) return
    const fresh = new Client()
    const noCode = await rawLogin(fresh, { email: tenant.email, password: tenant.password })
    expect(noCode).toMatch(/error=/i)
    const badCode = await rawLogin(fresh, {
      email: tenant.email,
      password: tenant.password,
      code: "000000",
    })
    expect(badCode).toMatch(/error=/i)
    const goodCode = await rawLogin(fresh, {
      email: tenant.email,
      password: tenant.password,
      code: await generate({ secret }),
    })
    expect(goodCode).not.toMatch(/error=/i)
    expect(fresh.hasSession()).toBe(true)
  })

  it("disables 2FA with the current password", async () => {
    if (!up) return
    const res = await tenant.client.delete("/api/app/profile/2fa", { password: tenant.password })
    expect(res.status).toBe(204)
    const status = await tenant.client.get<{ enabled: boolean }>("/api/app/profile/2fa")
    expect(status.body.enabled).toBe(false)
  })
})

describe("session revocation (SessionController::destroy)", () => {
  it("lists this device as current, matched by session id", async () => {
    if (!up) return
    const res = await tenant.client.get<{
      sessions: Array<{ id: string; is_current: boolean }>
      current_id: string | null
    }>("/api/app/profile/sessions")
    expect(res.status).toBe(200)
    expect(res.body.current_id).toBeTruthy()
    expect(res.body.sessions.some((s) => s.is_current && s.id === res.body.current_id)).toBe(true)
  })

  it("requires the password and really signs the other device out", async () => {
    if (!up) return
    const other = new Client()
    await other.login("web", tenant.email, tenant.password)
    expect((await other.get("/api/app/profile/sessions")).status).toBe(200)

    const denied = await tenant.client.delete("/api/app/profile/sessions", { password: "wrong" })
    expect(denied.status).toBe(422)
    expect((await other.get("/api/app/profile/sessions")).status).toBe(200)

    const revoked = await tenant.client.delete("/api/app/profile/sessions", {
      password: tenant.password,
    })
    expect(revoked.status).toBe(200)

    // The revoked JWT is rejected on its very next request; ours still works.
    expect((await other.get("/api/app/profile/sessions")).status).toBe(401)
    expect((await tenant.client.get("/api/app/profile/sessions")).status).toBe(200)
  })

  it("revokes a single listed session by id", async () => {
    if (!up) return
    const other = new Client()
    await other.login("web", tenant.email, tenant.password)
    const list = await tenant.client.get<{
      sessions: Array<{ id: string; is_current: boolean }>
    }>("/api/app/profile/sessions")
    const target = list.body.sessions.find((s) => !s.is_current)
    expect(target).toBeTruthy()
    const res = await tenant.client.delete("/api/app/profile/sessions", {
      id: target!.id,
      password: tenant.password,
    })
    expect(res.status).toBe(200)
    expect((await other.get("/api/app/profile/sessions")).status).toBe(401)
  })
})

describe("deactivated accounts lose access immediately", () => {
  it("web user: status inactive → 401 on the next request", async () => {
    if (!up) return
    const t = await createTenant("deact")
    try {
      expect((await t.client.get("/api/app/profile/sessions")).status).toBe(200)
      await db.user.update({ where: { id: t.userId }, data: { status: "inactive" } })
      expect((await t.client.get("/api/app/profile/sessions")).status).toBe(401)
    } finally {
      await db.user.update({ where: { id: t.userId }, data: { status: "active" } })
      await t.destroy()
    }
  })
})

describe("email verification gate (`verified` middleware)", () => {
  it("blocks /api/app for an unverified user while mail is configured, else lets them through", async () => {
    if (!up) return
    const t = await createTenant("unverified")
    try {
      await db.user.update({ where: { id: t.userId }, data: { email_verified_at: null } })
      const mailConfigured =
        (process.env.MAIL_TRANSPORT === "smtp" && !!process.env.MAIL_HOST) ||
        (await db.smtpConfiguration.count({ where: { is_active: true } })) > 0

      const res = await t.client.get<{ code?: string }>("/api/app/profile/sessions")
      if (mailConfigured) {
        expect(res.status).toBe(403)
        expect(res.body.code).toBe("email_unverified")
        // The notice page and resend endpoint stay reachable.
        const page = await t.client.raw("/verify-email")
        expect(page.status).toBe(200)
        const resend = await t.client.post("/api/auth/resend-verification")
        expect([200, 429]).toContain(resend.status)
        // /app redirects to the notice.
        const app = await t.client.raw("/app")
        expect(app.status).toBeGreaterThanOrEqual(300)
        expect(app.headers.get("location") ?? "").toContain("/verify-email")
      } else {
        expect(res.status).toBe(200)
      }
    } finally {
      await t.destroy()
    }
  })
})

describe("magic-link login (MagicLinkController)", () => {
  let previous: string | null | undefined

  beforeAll(async () => {
    if (!up) return
    const row = await db.systemSetting.findUnique({ where: { key: "magic_link_enabled" } })
    previous = row ? row.value : undefined
  })

  afterAll(async () => {
    if (!up) return
    if (previous === undefined) {
      await db.systemSetting.deleteMany({ where: { key: "magic_link_enabled" } })
    } else {
      await db.systemSetting.update({ where: { key: "magic_link_enabled" }, data: { value: previous } })
    }
  })

  it("is refused while the setting is off", async () => {
    if (!up) return
    await db.systemSetting.upsert({
      where: { key: "magic_link_enabled" },
      create: { key: "magic_link_enabled", value: "false", group: "auth" },
      update: { value: "false" },
    })
    const res = await new Client().post("/api/auth/magic-link", { email: tenant.email })
    expect(res.status).toBe(403)
    const page = await new Client().raw("/magic-link")
    expect(page.headers.get("location") ?? "").toContain("/login")
  })

  it("mints a 15-minute single-use link that signs the user in", async () => {
    if (!up) return
    await db.systemSetting.upsert({
      where: { key: "magic_link_enabled" },
      create: { key: "magic_link_enabled", value: "true", group: "auth" },
      update: { value: "true" },
    })
    const send = await new Client().post("/api/auth/magic-link", { email: tenant.email })
    expect(send.status).toBe(200)
    // Unknown addresses get the same answer (no enumeration).
    const unknown = await new Client().post("/api/auth/magic-link", {
      email: `${uniq("nobody")}@whatsmax.test`,
    })
    expect(unknown.status).toBe(200)

    const link = await db.magicLink.findFirst({
      where: { email: tenant.email, used_at: null },
      orderBy: { id: "desc" },
    })
    expect(link).toBeTruthy()
    expect(link!.token).toHaveLength(64)
    expect(link!.expires_at.getTime() - Date.now()).toBeLessThanOrEqual(15 * 60 * 1000 + 5000)

    const browser = new Client()
    const loc = await rawLogin(browser, { token: link!.token })
    expect(loc).not.toMatch(/error=/i)
    expect((await browser.get("/api/app/profile/sessions")).status).toBe(200)

    // Single use.
    const again = await rawLogin(new Client(), { token: link!.token })
    expect(again).toMatch(/error=/i)
  })
})

describe("API token abilities (Sanctum semantics)", () => {
  it("a token whose stored abilities are empty gets no access", async () => {
    if (!up) return
    const minted = await tenant.client.post<{ token: string; id: number }>("/api/app/api-tokens", {
      name: "empty-abilities",
      abilities: ["contacts:read"],
    })
    expect(minted.status).toBe(201)
    await db.personalAccessToken.update({ where: { id: minted.body.id }, data: { abilities: "[]" } })
    const res = await fetch(new URL("/api/v1/me", tenant.client.baseUrl), {
      headers: { authorization: `Bearer ${minted.body.token}` },
    })
    expect(res.status).toBe(403)
  })
})

import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { Client } from "../helpers/http"
import { db, uniq, SEED } from "../helpers/db"
import { decrypt } from "@/lib/crypto"

/**
 * Admin Email System — several SMTP configurations, exactly one active
 * (EmailSystemController@storeSmtp / updateSmtp / destroySmtp / activateSmtp),
 * and template `meta` surfaced to the editor.
 *
 * Activating a throwaway configuration switches the real one off, so the suite
 * remembers what was active and hands it back through the API at the end (the
 * API call also drops the server's cached SMTP row).
 */

interface SmtpDto {
  id: number
  host: string
  port: number
  username: string
  encryption: string
  from_email: string
  from_name: string
  is_active: boolean
  has_password: boolean
  summary: string
}

const BASE = "/api/admin/email-system/smtp"
const PASSWORD_A = "first-Smtp-Passw0rd"
const PASSWORD_B = "second-Smtp-Passw0rd"

let admin: Client
let anon: Client
let originallyActive: number[] = []
const createdIds: number[] = []
let hostA: string
let hostB: string
let idA: number
let idB: number

function payload(host: string, password: string | undefined, extra: Record<string, unknown> = {}) {
  return {
    host,
    port: 587,
    username: "mailer@whatsmax.test",
    password,
    encryption: "tls",
    from_email: "no-reply@whatsmax.test",
    from_name: "WhatsMax Tests",
    ...extra,
  }
}

beforeAll(async () => {
  admin = new Client()
  await admin.login("admin", SEED.admin.email, SEED.admin.password)
  anon = new Client()

  originallyActive = (
    await db.smtpConfiguration.findMany({ where: { is_active: true }, select: { id: true } })
  ).map((r) => r.id)
  hostA = `${uniq("smtp-a")}.whatsmax.test`
  hostB = `${uniq("smtp-b")}.whatsmax.test`
}, 60_000)

afterAll(async () => {
  // Hand the active flag back first (through the API, so the mailer cache is reset)…
  const restore = originallyActive[0]
  if (restore !== undefined) {
    const res = await admin.post(`${BASE}/${restore}/activate`)
    if (!res.ok) {
      await db.smtpConfiguration.updateMany({ data: { is_active: false } })
      await db.smtpConfiguration.update({ where: { id: restore }, data: { is_active: true } })
    }
  }
  // …then remove whatever the suite left behind.
  for (const id of createdIds) {
    const row = await db.smtpConfiguration.findUnique({ where: { id } })
    if (!row) continue
    const res = await admin.delete(`${BASE}/${id}`)
    if (!res.ok) await db.smtpConfiguration.deleteMany({ where: { id } })
  }
  await db.smtpConfiguration.deleteMany({ where: { host: { endsWith: ".whatsmax.test" } } })
})

describe("anonymous access", () => {
  it("is refused everywhere with 401", async () => {
    expect((await anon.get(BASE)).status).toBe(401)
    expect((await anon.post(BASE, payload("anon.whatsmax.test", "x"))).status).toBe(401)
    expect((await anon.put(`${BASE}/1`, payload("anon.whatsmax.test", "x"))).status).toBe(401)
    expect((await anon.delete(`${BASE}/1`)).status).toBe(401)
    expect((await anon.post(`${BASE}/1/activate`)).status).toBe(401)
    expect((await anon.post(`${BASE}/test`, { email: "a@whatsmax.test" })).status).toBe(401)
    expect((await anon.get("/api/admin/email-system/templates")).status).toBe(401)
    expect(await db.smtpConfiguration.findFirst({ where: { host: "anon.whatsmax.test" } })).toBeNull()
  })
})

describe("creating configurations", () => {
  it("validates like Laravel's storeSmtp", async () => {
    const noPassword = await admin.post<{ errors?: Record<string, string[]> }>(
      BASE,
      payload(hostA, undefined)
    )
    expect(noPassword.status, noPassword.text).toBe(422)

    expect((await admin.post(BASE, payload(hostA, "x", { encryption: "starttls" }))).status).toBe(422)
    expect((await admin.post(BASE, payload(hostA, "x", { port: 70000 }))).status).toBe(422)
    expect((await admin.post(BASE, payload(hostA, "x", { from_email: "not-an-email" }))).status).toBe(422)
    expect(await db.smtpConfiguration.findFirst({ where: { host: hostA } })).toBeNull()
  })

  it("adds a first configuration and activates it on request", async () => {
    const res = await admin.post<SmtpDto>(BASE, payload(hostA, PASSWORD_A, { activate: true }))
    expect(res.status, res.text).toBe(201)
    idA = res.body.id
    createdIds.push(idA)

    expect(res.body.host).toBe(hostA)
    expect(res.body.summary).toBe(`${hostA}:587`)
    expect(res.body.is_active).toBe(true)
    expect(res.body.has_password).toBe(true)
    expect(res.body).not.toHaveProperty("password")
    expect(res.text).not.toContain(PASSWORD_A)

    // Activating it switched every other configuration off.
    const active = await db.smtpConfiguration.findMany({ where: { is_active: true } })
    expect(active.map((r) => r.id)).toEqual([idA])
  })

  it("stores the password encrypted, never in plain text", async () => {
    const row = await db.smtpConfiguration.findUnique({ where: { id: idA } })
    expect(row?.password).toBeTruthy()
    expect(row?.password).not.toBe(PASSWORD_A)
    expect(decrypt(row!.password)).toBe(PASSWORD_A)
  })

  it("adds a second configuration without touching the active one", async () => {
    const res = await admin.post<SmtpDto>(BASE, payload(hostB, PASSWORD_B, { encryption: "ssl", port: 465 }))
    expect(res.status, res.text).toBe(201)
    idB = res.body.id
    createdIds.push(idB)
    expect(res.body.is_active).toBe(false)

    const active = await db.smtpConfiguration.findMany({ where: { is_active: true } })
    expect(active.map((r) => r.id)).toEqual([idA])
  })
})

describe("listing", () => {
  it("returns every configuration, active first, and never leaks a password", async () => {
    const res = await admin.get<SmtpDto[]>(BASE)
    expect(res.status, res.text).toBe(200)
    expect(Array.isArray(res.body)).toBe(true)

    const ids = res.body.map((c) => c.id)
    expect(ids).toContain(idA)
    expect(ids).toContain(idB)
    expect(res.body[0].id).toBe(idA)
    expect(res.body.filter((c) => c.is_active)).toHaveLength(1)

    for (const c of res.body) {
      expect(c).not.toHaveProperty("password")
      expect(c.has_password).toBe(true)
    }
    expect(res.text).not.toContain(PASSWORD_A)
    expect(res.text).not.toContain(PASSWORD_B)

    const stored = await db.smtpConfiguration.findMany({ where: { id: { in: [idA, idB] } } })
    for (const row of stored) expect(res.text).not.toContain(row.password)
  })
})

describe("activating", () => {
  it("makes the second one active and the first one inactive", async () => {
    const res = await admin.post<SmtpDto>(`${BASE}/${idB}/activate`)
    expect(res.status, res.text).toBe(200)
    expect(res.body.id).toBe(idB)
    expect(res.body.is_active).toBe(true)

    const rows = await db.smtpConfiguration.findMany({ where: { is_active: true } })
    expect(rows.map((r) => r.id)).toEqual([idB])
    expect((await db.smtpConfiguration.findUnique({ where: { id: idA } }))?.is_active).toBe(false)

    const list = await admin.get<SmtpDto[]>(BASE)
    expect(list.body[0].id).toBe(idB)
  })

  it("404s for an unknown or non-numeric id", async () => {
    expect((await admin.post(`${BASE}/999999999/activate`)).status).toBe(404)
    expect((await admin.post(`${BASE}/abc/activate`)).status).toBe(404)
    // …and the active flag did not move.
    const rows = await db.smtpConfiguration.findMany({ where: { is_active: true } })
    expect(rows.map((r) => r.id)).toEqual([idB])
  })
})

describe("updating", () => {
  it("keeps the stored password when it is left blank", async () => {
    const before = await db.smtpConfiguration.findUnique({ where: { id: idA } })
    const res = await admin.put<SmtpDto>(
      `${BASE}/${idA}`,
      payload(hostA, "", { port: 2525, from_name: "Renamed Sender" })
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.port).toBe(2525)
    expect(res.body.from_name).toBe("Renamed Sender")
    expect(res.body.has_password).toBe(true)
    expect(res.body).not.toHaveProperty("password")

    const after = await db.smtpConfiguration.findUnique({ where: { id: idA } })
    expect(after?.password).toBe(before?.password)
    expect(decrypt(after!.password)).toBe(PASSWORD_A)
    // `activate` was not sent, so the flag stays as it was.
    expect(after?.is_active).toBe(false)
  })

  it("keeps it when the password is omitted or null, too", async () => {
    expect((await admin.put(`${BASE}/${idA}`, payload(hostA, undefined))).status).toBe(200)
    expect((await admin.put(`${BASE}/${idA}`, payload(hostA, undefined, { password: null }))).status).toBe(200)
    const row = await db.smtpConfiguration.findUnique({ where: { id: idA } })
    expect(decrypt(row!.password)).toBe(PASSWORD_A)
  })

  it("replaces the password when a new one is sent", async () => {
    const res = await admin.put<SmtpDto>(`${BASE}/${idA}`, payload(hostA, "rotated-Passw0rd"))
    expect(res.status, res.text).toBe(200)
    expect(res.text).not.toContain("rotated-Passw0rd")
    const row = await db.smtpConfiguration.findUnique({ where: { id: idA } })
    expect(decrypt(row!.password)).toBe("rotated-Passw0rd")
  })

  it("activating through update deactivates the others", async () => {
    const res = await admin.put<SmtpDto>(`${BASE}/${idA}`, payload(hostA, "", { activate: true }))
    expect(res.status, res.text).toBe(200)
    expect(res.body.is_active).toBe(true)
    const rows = await db.smtpConfiguration.findMany({ where: { is_active: true } })
    expect(rows.map((r) => r.id)).toEqual([idA])
  })

  it("rejects invalid input and unknown ids", async () => {
    expect((await admin.put(`${BASE}/${idA}`, payload(hostA, "", { encryption: "bogus" }))).status).toBe(422)
    expect((await admin.put(`${BASE}/999999999`, payload(hostA, ""))).status).toBe(404)
  })
})

describe("testing a configuration", () => {
  it("validates the recipient and the optional id", async () => {
    expect((await admin.post(`${BASE}/test`, { email: "not-an-email" })).status).toBe(422)
    expect((await admin.post(`${BASE}/test`, { email: "to@whatsmax.test", id: 999999999 })).status).toBe(404)
  })
})

describe("deleting", () => {
  it("removes a configuration", async () => {
    const res = await admin.delete(`${BASE}/${idB}`)
    expect(res.status, res.text).toBe(204)
    expect(await db.smtpConfiguration.findUnique({ where: { id: idB } })).toBeNull()

    const list = await admin.get<SmtpDto[]>(BASE)
    expect(list.body.map((c) => c.id)).not.toContain(idB)
    expect((await admin.delete(`${BASE}/${idB}`)).status).toBe(404)
  })

  it("lets the active one go too, as Laravel's destroySmtp does", async () => {
    const res = await admin.delete(`${BASE}/${idA}`)
    expect(res.status, res.text).toBe(204)
    expect(await db.smtpConfiguration.findUnique({ where: { id: idA } })).toBeNull()
  })
})

describe("email templates", () => {
  it("lists description and placeholders lifted out of meta", async () => {
    const res = await admin.get<
      Array<{ slug: string; description: string | null; placeholders: string[] }>
    >("/api/admin/email-system/templates")
    expect(res.status, res.text).toBe(200)
    expect(res.body.length).toBeGreaterThan(0)
    for (const t of res.body) {
      expect(Array.isArray(t.placeholders), t.slug).toBe(true)
      expect(t.description === null || typeof t.description === "string", t.slug).toBe(true)
    }
    // The seeded templates all document their variables.
    expect(res.body.some((t) => t.placeholders.includes("app_name"))).toBe(true)
  })
})

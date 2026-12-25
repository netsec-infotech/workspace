import { describe, it, expect, beforeAll, afterAll } from "vitest"
import bcrypt from "bcryptjs"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { Client } from "../helpers/http"
import { db, uniq } from "../helpers/db"

/**
 * Client settings, notification preferences and the GDPR data export —
 * Client/SettingsController, NotificationController@updatePreferences and
 * Settings/DataExportController parity, including the administrator gate on
 * the organisation block and the signed-token download.
 */

let owner: TestTenant
let clientId: number
let staffEmail: string
let staffId: number
let staff: Client
const STAFF_PASSWORD = "Str0ng-Passw0rd"

beforeAll(async () => {
  owner = await createTenant("settings-owner")

  // Give the tenant a client row (organisation) like a registered account has.
  const client = await db.client.create({
    data: { name: "Settings Org", status: "active", base_currency: "USD" },
  })
  clientId = client.id
  await db.user.update({ where: { id: owner.userId }, data: { client_id: clientId } })
  await db.workspace.update({ where: { id: owner.workspaceId }, data: { client_id: clientId } })

  // A staff member of the same workspace (client_role staff, membership member).
  staffEmail = `${uniq("settings-staff")}@whatsmax.test`
  const staffRow = await db.user.create({
    data: {
      name: "Settings Staff",
      email: staffEmail,
      password: await bcrypt.hash(STAFF_PASSWORD, 10),
      role: "client",
      client_role: "staff",
      status: "active",
      client_id: clientId,
      workspace_id: owner.workspaceId,
      email_verified_at: new Date(),
    },
  })
  staffId = staffRow.id
  await db.workspaceUser.create({
    data: { workspace_id: owner.workspaceId, user_id: staffId, role: "member" },
  })
  staff = new Client()
  await staff.login("web", staffEmail, STAFF_PASSWORD)
}, 60_000)

afterAll(async () => {
  await db.notificationPreference.deleteMany({ where: { user_id: { in: [owner.userId, staffId] } } })
  await db.notification.deleteMany({ where: { notifiable_id: { in: [owner.userId, staffId] } } })
  await db.workspaceUser.deleteMany({ where: { user_id: staffId } })
  await db.user.deleteMany({ where: { id: staffId } })
  await owner?.destroy()
  await db.clientSetting.deleteMany({ where: { client_id: clientId } })
  await db.client.deleteMany({ where: { id: clientId } })
})

describe("settings", () => {
  it("returns preferences, workspace and organisation for an administrator", async () => {
    const res = await owner.client.get<{
      workspace: { id: number }
      client: { id: number; name: string } | null
      can_manage: boolean
      digest_enabled: boolean
      preferences: { display_currency: string; timezone: string }
    }>("/api/app/settings")
    expect(res.status, res.text).toBe(200)
    expect(res.body.workspace.id).toBe(owner.workspaceId)
    expect(res.body.can_manage).toBe(true)
    expect(res.body.client?.id).toBe(clientId)
    expect(res.body.digest_enabled).toBe(true)
  })

  it("hides the organisation block from staff", async () => {
    const res = await staff.get<{ client: unknown; can_manage: boolean }>("/api/app/settings")
    expect(res.status, res.text).toBe(200)
    expect(res.body.can_manage).toBe(false)
    expect(res.body.client).toBeNull()
  })

  it("lets an administrator save organisation fields and the digest toggle", async () => {
    const res = await owner.client.put("/api/app/settings", {
      name: "Renamed WS",
      client_name: "Settings Org Ltd",
      client_email: "org@example.com",
      client_phone: "+15550001111",
      client_address: "1 Main St",
      weekly_digest_enabled: false,
      timezone: "Asia/Dhaka",
      display_currency: "USD",
    })
    expect(res.status, res.text).toBe(200)

    const client = await db.client.findUnique({ where: { id: clientId } })
    expect(client?.name).toBe("Settings Org Ltd")
    expect(client?.email).toBe("org@example.com")
    expect(client?.phone).toBe("+15550001111")
    const ws = await db.workspace.findUnique({ where: { id: owner.workspaceId } })
    expect(ws?.name).toBe("Renamed WS")
    const digest = await db.clientSetting.findUnique({
      where: { client_id_key: { client_id: clientId, key: "weekly_digest_enabled" } },
    })
    expect(digest?.value).toBe("0")
    const user = await db.user.findUnique({ where: { id: owner.userId } })
    expect(user?.timezone).toBe("Asia/Dhaka")
    expect(user?.display_currency).toBe("USD")
  })

  it("rejects an invalid timezone with 422", async () => {
    const res = await owner.client.put<{ errors: Record<string, string[]> }>("/api/app/settings", {
      timezone: "Mars/Olympus",
    })
    expect(res.status).toBe(422)
    expect(res.body.errors).toHaveProperty("timezone")
  })

  it("forbids staff from changing workspace or organisation fields (SettingsController.php:101)", async () => {
    const res = await staff.put("/api/app/settings", { name: "Hijacked" })
    expect(res.status, res.text).toBe(403)
    const ws = await db.workspace.findUnique({ where: { id: owner.workspaceId } })
    expect(ws?.name).toBe("Renamed WS")

    const org = await staff.put("/api/app/settings", { client_name: "Hijacked Org" })
    expect(org.status).toBe(403)
  })

  it("still lets staff save their own preferences", async () => {
    const res = await staff.put("/api/app/settings", { timezone: "Europe/Paris" })
    expect(res.status, res.text).toBe(200)
    const row = await db.user.findUnique({ where: { id: staffId } })
    expect(row?.timezone).toBe("Europe/Paris")
  })
})

describe("notification preferences", () => {
  it("defaults to enabled with no stored rows", async () => {
    const res = await owner.client.get<{ preferences: Record<string, Record<string, boolean>>; events: string[] }>(
      "/api/app/notifications/preferences"
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.events).toContain("campaign_completed")
    expect(res.body.preferences.campaign_completed?.mail).toBeUndefined()
  })

  it("persists a toggle per (event, channel)", async () => {
    const res = await owner.client.post<{ preferences: Record<string, Record<string, boolean>> }>(
      "/api/app/notifications/preferences",
      { preferences: [{ event: "campaign_completed", channel: "mail", enabled: false }] }
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.preferences.campaign_completed.mail).toBe(false)
    const row = await db.notificationPreference.findUnique({
      where: { user_id_channel_event: { user_id: owner.userId, channel: "mail", event: "campaign_completed" } },
    })
    expect(row?.enabled).toBe(false)
  })

  it("rejects channels outside mail/web_push (Laravel in:mail,web_push)", async () => {
    const res = await owner.client.post("/api/app/notifications/preferences", {
      preferences: [{ event: "mention", channel: "database", enabled: false }],
    })
    expect(res.status).toBe(422)
  })

  it("never stores the unavailable new_message/mail combination", async () => {
    const res = await owner.client.post("/api/app/notifications/preferences", {
      preferences: [{ event: "new_message", channel: "mail", enabled: false }],
    })
    expect(res.status).toBe(200)
    const row = await db.notificationPreference.findFirst({
      where: { user_id: owner.userId, channel: "mail", event: "new_message" },
    })
    expect(row).toBeNull()
  })

  it("serves the bell endpoints", async () => {
    const count = await owner.client.get<{ count: number }>("/api/app/notifications/unread-count")
    expect(count.status).toBe(200)
    expect(typeof count.body.count).toBe("number")
    const recent = await owner.client.get<unknown[]>("/api/app/notifications/recent")
    expect(recent.status).toBe(200)
    expect(Array.isArray(recent.body)).toBe(true)
    expect(recent.body.length).toBeLessThanOrEqual(10)
  })
})

describe("data export", () => {
  it("requires a session to request an export", async () => {
    const anon = new Client()
    const res = await anon.post("/api/app/settings/data-export")
    expect([401, 403]).toContain(res.status)
  })

  it("queues an export for the active workspace", async () => {
    const res = await owner.client.post<{ message: string }>("/api/app/settings/data-export")
    expect(res.status, res.text).toBe(200)
    expect(res.body.message).toMatch(/export/i)
  })

  it("reports the latest export (none yet, or the queued one) to the requester", async () => {
    const res = await owner.client.get<{ latest_export: unknown }>("/api/app/settings/data-export")
    expect(res.status).toBe(200)
    expect(res.body).toHaveProperty("latest_export")
  })

  it("refuses a forged or malformed download token", async () => {
    const anon = new Client()
    const forged = await anon.get("/api/app/settings/data-export/download?token=abc.def")
    expect(forged.status).toBe(403)
    const missing = await anon.get("/api/app/settings/data-export/download")
    expect(missing.status).toBe(403)
  })

  it("never serves an export from the public web root", async () => {
    const anon = new Client()
    const res = await anon.raw(`/exports/${owner.workspaceId}/export_20260101_000000.zip`)
    expect(res.status).toBe(404)
  })
})

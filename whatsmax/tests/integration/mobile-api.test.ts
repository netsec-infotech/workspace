import { describe, it, expect, beforeAll, afterAll } from "vitest"
import crypto from "node:crypto"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { BearerClient } from "../helpers/http"
import { BASE_URL } from "../setup/env"
import { db } from "../helpers/db"

/**
 * The mobile agent API (/api/v1/auth + /api/v1/mobile) as the Flutter app
 * drives it: JSON login, multipart profile (name + avatar), multipart reply
 * attachments, `message`-keyed framework 404s and the inbox bootstrap.
 */

let tenant: TestTenant
let token: string
let conversationUuid: string
let contactId: number
let channelAccountId: number

// 1×1 transparent PNG.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64"
)

async function multipart<T = unknown>(path: string, form: FormData, bearer = token) {
  const res = await fetch(new URL(path, BASE_URL), {
    method: "POST",
    headers: { authorization: `Bearer ${bearer}` },
    body: form,
  })
  const text = await res.text()
  let body: unknown = text
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    /* keep text */
  }
  return { status: res.status, body: body as T, text }
}

beforeAll(async () => {
  tenant = await createTenant("mobile")
  const login = await fetch(new URL("/api/v1/auth/login", BASE_URL), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: tenant.email, password: tenant.password, device_name: "vitest" }),
  })
  const body = (await login.json()) as { token: string }
  token = body.token

  const contact = await db.contact.create({
    data: {
      uuid: crypto.randomUUID(),
      workspace_id: tenant.workspaceId,
      phone_e164: "+15557770101",
      first_name: "Mobile",
      last_name: "Contact",
    },
  })
  contactId = contact.id
  const account = await db.channelAccount.create({
    data: {
      workspace_id: tenant.workspaceId,
      channel: "whatsapp",
      display_name: "Test WA",
      phone_number_id: "000000",
      status: "active",
    },
  })
  channelAccountId = account.id
  const conversation = await db.conversation.create({
    data: {
      uuid: crypto.randomUUID(),
      workspace_id: tenant.workspaceId,
      contact_id: contact.id,
      channel_account_id: account.id,
      status: "open",
      last_message_at: new Date(),
      // A recent inbound keeps the 24h window open.
      last_inbound_at: new Date(),
    },
  })
  conversationUuid = conversation.uuid
  await db.message.create({
    data: {
      conversation_id: conversation.id,
      direction: "in",
      channel: "whatsapp",
      type: "text",
      body: "hi",
      status: "delivered",
      sent_by: "human",
      sent_at: new Date(),
    },
  })
}, 90_000)

afterAll(async () => {
  await db.message.deleteMany({ where: { conversation: { workspace_id: tenant.workspaceId } } })
  await db.internalNote.deleteMany({ where: { conversation: { workspace_id: tenant.workspaceId } } })
  await db.conversation.deleteMany({ where: { workspace_id: tenant.workspaceId } })
  await db.channelAccount.deleteMany({ where: { workspace_id: tenant.workspaceId } })
  await db.user.update({ where: { id: tenant.userId }, data: { avatar: null } })
  await tenant?.destroy()
})

describe("auth", () => {
  it("login returns a bearer token and the MobileAuthController user payload", async () => {
    const res = await fetch(new URL("/api/v1/auth/login", BASE_URL), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: tenant.email, password: tenant.password }),
    })
    expect(res.status).toBe(200)
    const body = (await res.json()) as { token: string; user: Record<string, unknown> }
    expect(body.token).toMatch(/^\d+\|/)
    expect(Object.keys(body.user).sort()).toEqual(
      ["avatar", "current_workspace_id", "demo_mode", "email", "id", "name", "role", "workspace_id"].sort()
    )
    expect(body.user.avatar).toBeNull()
    expect(body.user.demo_mode).toBe(false)
    const row = await db.personalAccessToken.findUnique({ where: { id: Number(body.token.split("|")[0]) } })
    expect(row?.name).toBe("ChatAgent Mobile") // default device name
  })

  it("wrong credentials are a 422 with errors.email", async () => {
    const res = await fetch(new URL("/api/v1/auth/login", BASE_URL), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: tenant.email, password: "nope" }),
    })
    expect(res.status).toBe(422)
    const body = (await res.json()) as { message: string; errors: Record<string, string[]> }
    expect(body.errors.email).toEqual(["The provided credentials are incorrect."])
    expect(body.message).toBe("The provided credentials are incorrect.")
  })

  it("/auth/me includes the workspace block", async () => {
    const res = await new BearerClient(token).get<{ workspace: { id: number; name: string } | null }>("/api/v1/auth/me")
    expect(res.status).toBe(200)
    expect(res.body.workspace?.id).toBe(tenant.workspaceId)
  })
})

describe("profile (multipart)", () => {
  it("updates the display name from a multipart body and returns the user", async () => {
    const form = new FormData()
    form.append("name", "Agent Renamed")
    const res = await multipart<{ name: string; avatar: string | null; workspace: unknown }>("/api/v1/auth/profile", form)
    expect(res.status, res.text).toBe(200)
    expect(res.body.name).toBe("Agent Renamed")
    expect(res.body).toHaveProperty("workspace")
    const row = await db.user.findUnique({ where: { id: tenant.userId } })
    expect(row?.name).toBe("Agent Renamed")
  })

  it("uploads, returns and then removes an avatar", async () => {
    const form = new FormData()
    form.append("avatar", new Blob([PNG], { type: "image/png" }), "avatar.png")
    const up = await multipart<{ avatar: string | null }>("/api/v1/auth/profile", form)
    expect(up.status, up.text).toBe(200)
    expect(up.body.avatar).toMatch(/^https?:\/\/.*\.png$/)
    const stored = await db.user.findUnique({ where: { id: tenant.userId } })
    expect(stored?.avatar).toMatch(/avatars\/.+\.png$/)

    const rm = new FormData()
    rm.append("remove_avatar", "true")
    const down = await multipart<{ avatar: string | null }>("/api/v1/auth/profile", rm)
    expect(down.status, down.text).toBe(200)
    expect(down.body.avatar).toBeNull()
    expect((await db.user.findUnique({ where: { id: tenant.userId } }))?.avatar).toBeNull()
  })

  it("rejects a non-image avatar and an empty name with an errors map", async () => {
    const form = new FormData()
    form.append("avatar", new Blob([Buffer.from("<html></html>")], { type: "image/png" }), "x.png")
    const res = await multipart<{ message: string; errors: Record<string, string[]> }>("/api/v1/auth/profile", form)
    expect(res.status).toBe(422)
    expect(res.body.errors.avatar?.[0]).toMatch(/image/)

    const blank = new FormData()
    blank.append("name", "   ")
    const res2 = await multipart<{ errors: Record<string, string[]> }>("/api/v1/auth/profile", blank)
    expect(res2.status).toBe(422)
    expect(res2.body.errors.name).toEqual(["The name field is required."])
  })
})

describe("conversations", () => {
  it("lists with {data, meta:{current_page,last_page,total}} and ISO-8601 timestamps", async () => {
    const res = await new BearerClient(token).get<{
      data: { uuid: string; last_message_at: string; contact: { name: string } }[]
      meta: { current_page: number; last_page: number; total: number }
    }>("/api/v1/mobile/conversations?folder=all")
    expect(res.status, res.text).toBe(200)
    const mine = res.body.data.find((c) => c.uuid === conversationUuid)!
    expect(mine).toBeDefined()
    expect(mine.last_message_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+00:00$/)
    expect(mine.contact.name).toBe("Mobile Contact")
    expect(Object.keys(res.body.meta).sort()).toEqual(["current_page", "last_page", "total"])
  })

  it("unknown uuid is a framework 404 (`message`)", async () => {
    const res = await new BearerClient(token).get<{ message: string }>("/api/v1/mobile/conversations/not-a-uuid")
    expect(res.status).toBe(404)
    expect(res.body).toHaveProperty("message")
    expect(res.body).not.toHaveProperty("error")
  })

  it("reply: text without a body is a 422 `error`", async () => {
    const res = await new BearerClient(token).post<{ error: string }>(
      `/api/v1/mobile/conversations/${conversationUuid}/reply`,
      { type: "text" }
    )
    expect(res.status).toBe(422)
    expect(res.body.error).toBe("Message body is required.")
  })

  it("reply: multipart attachment outside the mime allow-list is a validation 422", async () => {
    const form = new FormData()
    form.append("attachment", new Blob([Buffer.from("MZ\x90\x00")], { type: "application/octet-stream" }), "tool.exe")
    const res = await multipart<{ message: string; errors: Record<string, string[]> }>(
      `/api/v1/mobile/conversations/${conversationUuid}/reply`,
      form
    )
    expect(res.status, res.text).toBe(422)
    expect(res.body.errors.attachment?.[0]).toMatch(/file of type/)

    // Same bytes renamed to an allowed extension: content sniffing still refuses it.
    const renamed = new FormData()
    renamed.append("attachment", new Blob([Buffer.from("<svg onload=alert(1)>")], { type: "image/png" }), "img.png")
    const res2 = await multipart<{ errors: Record<string, string[]> }>(
      `/api/v1/mobile/conversations/${conversationUuid}/reply`,
      renamed
    )
    expect(res2.status).toBe(422)
    expect(res2.body.errors.attachment).toBeTruthy()
  })

  it("reply: a valid image attachment without a WhatsApp account is a 422 `error`", async () => {
    const form = new FormData()
    form.append("attachment", new Blob([PNG], { type: "image/png" }), "pic.png")
    form.append("body", "caption")
    const res = await multipart<{ error: string }>(`/api/v1/mobile/conversations/${conversationUuid}/reply`, form)
    // No Cloud API credentials on the test account → Laravel's "No active WhatsApp account." path.
    expect(res.status, res.text).toBe(422)
    expect(res.body.error).toBe("No active WhatsApp account.")
  })

  it("start reuses the existing (contact, account) thread whatever its status", async () => {
    await db.conversation.updateMany({ where: { uuid: conversationUuid }, data: { status: "resolved" } })
    const res = await new BearerClient(token).post<{ conversation: { uuid: string } }>("/api/v1/mobile/conversations", {
      contact_id: contactId,
      channel_account_id: channelAccountId,
    })
    expect(res.status, res.text).toBe(201)
    expect(res.body.conversation.uuid).toBe(conversationUuid)
    expect(await db.conversation.count({ where: { workspace_id: tenant.workspaceId } })).toBe(1)

    const missing = await new BearerClient(token).post<{ message: string }>("/api/v1/mobile/conversations", {
      contact_id: contactId,
      channel_account_id: 999999999,
    })
    expect(missing.status).toBe(404)
    expect(missing.body).toHaveProperty("message")
  })

  it("assign validates membership with the same rule setup lists (users.workspace_id)", async () => {
    const setup = await new BearerClient(token).get<{ team_members: { id: number }[] }>("/api/v1/mobile/inbox/setup")
    expect(setup.status).toBe(200)
    expect(setup.body.team_members.some((m) => m.id === tenant.userId)).toBe(true)

    const ok = await new BearerClient(token).request<{ ok: boolean; assigned_user_id: number }>(
      `/api/v1/mobile/conversations/${conversationUuid}/assign`,
      { method: "PATCH", body: JSON.stringify({ user_id: tenant.userId }) }
    )
    expect(ok.status, ok.text).toBe(200)
    expect(ok.body.assigned_user_id).toBe(tenant.userId)
    const row = await db.conversation.findFirst({ where: { uuid: conversationUuid } })
    expect(row?.assigned_user_id).toBe(tenant.userId)

    const bad = await new BearerClient(token).request<{ message: string }>(
      `/api/v1/mobile/conversations/${conversationUuid}/assign`,
      { method: "PATCH", body: JSON.stringify({ user_id: 999999999 }) }
    )
    expect(bad.status).toBe(422)
    expect(bad.body.message).toBe("User not found in workspace.")
  })

  it("typing accepts form-encoded booleans", async () => {
    const res = await fetch(new URL(`/api/v1/mobile/conversations/${conversationUuid}/typing`, BASE_URL), {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/x-www-form-urlencoded" },
      body: "is_typing=1",
    })
    expect(res.status).toBe(200)
  })

  it("notes: create returns the note unwrapped (201) and list wraps in data", async () => {
    const created = await new BearerClient(token).post<{ id: number; body: string; user: { id: number } }>(
      `/api/v1/mobile/conversations/${conversationUuid}/notes`,
      { body: "internal" }
    )
    expect(created.status).toBe(201)
    expect(created.body.user.id).toBe(tenant.userId)
    const list = await new BearerClient(token).get<{ data: { id: number; user: { avatar: string | null } }[] }>(
      `/api/v1/mobile/conversations/${conversationUuid}/notes`
    )
    expect(list.body.data.some((n) => n.id === created.body.id)).toBe(true)
  })
})

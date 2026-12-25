import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { db, uniq } from "../helpers/db"

/**
 * WhatsApp configuration surfaces ported in the parity pass:
 *  - templates: update (PUT) and delete through the API (no Meta credentials
 *    on the WABA → local-only, like Laravel when CloudApiClient::forWorkspace
 *    returns null), index filters;
 *  - auto-replies: template/media payloads, schedule_json, partial PUT (the
 *    inline toggle must not wipe the payload), regex validation;
 *  - widgets: display_phone required, working_hours_json persisted, an edit
 *    that omits allowed_domains keeps the allow-list.
 */

let a: TestTenant
let b: TestTenant
let wabaId: number

beforeAll(async () => {
  a = await createTenant("wa-cfg-a")
  b = await createTenant("wa-cfg-b")
  const waba = await db.whatsappBusinessAccount.create({
    data: { workspace_id: a.workspaceId, waba_id: uniq("waba-cfg").slice(0, 40), status: "active" },
  })
  wabaId = waba.id
}, 60_000)

afterAll(async () => {
  for (const t of [a, b]) {
    if (!t) continue
    await db.whatsappTemplate.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.whatsappAutoReply.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.whatsappWidget.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.whatsappBusinessAccount.deleteMany({ where: { workspace_id: t.workspaceId } })
  }
  await a?.destroy()
  await b?.destroy()
})

describe("templates update / delete", () => {
  let id: number

  it("creates a template locally when the WABA has no credentials", async () => {
    const res = await a.client.post<{ id: number; status: string; waba_id: string }>("/api/app/whatsapp/templates", {
      name: `order_update_${Date.now()}`,
      language: "en_US",
      category: "UTILITY",
      components: [{ type: "BODY", text: "Your order {{1}} shipped.", example: { body_text: [["#1001"]] } }],
    })
    expect(res.status, res.text).toBe(201)
    expect(res.body.status).toBe("PENDING")
    id = res.body.id
    expect(wabaId).toBeTruthy()
  })

  it("updates category + components and keeps name/language", async () => {
    const before = await db.whatsappTemplate.findUnique({ where: { id } })
    const res = await a.client.put<{ category: string; name: string; components: unknown[] }>(
      `/api/app/whatsapp/templates/${id}`,
      {
        category: "MARKETING",
        components: [
          { type: "HEADER", format: "IMAGE", example: { header_handle: ["4:handle"] } },
          { type: "BODY", text: "Big sale on {{1}}!", example: { body_text: [["shoes"]] } },
          { type: "BUTTONS", buttons: [{ type: "URL", text: "Shop", url: "https://shop.test/{{1}}", example: ["https://shop.test/sale"] }] },
        ],
      }
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.category).toBe("MARKETING")
    expect(res.body.name).toBe(before!.name)
    expect(res.body.components).toHaveLength(3)
  })

  it("rejects a button without a label", async () => {
    const res = await a.client.put(`/api/app/whatsapp/templates/${id}`, {
      category: "MARKETING",
      components: [{ type: "BODY", text: "x" }, { type: "BUTTONS", buttons: [{ type: "QUICK_REPLY", text: "" }] }],
    })
    expect(res.status).toBe(422)
  })

  it("filters the index by status and search", async () => {
    const pending = await a.client.get<Array<{ id: number }>>("/api/app/whatsapp/templates?status=PENDING")
    expect(pending.body.map((t) => t.id)).toContain(id)
    const approved = await a.client.get<Array<{ id: number }>>("/api/app/whatsapp/templates?status=APPROVED")
    expect(approved.body.map((t) => t.id)).not.toContain(id)
    const search = await a.client.get<Array<{ id: number }>>("/api/app/whatsapp/templates?search=order_update")
    expect(search.body.map((t) => t.id)).toContain(id)
    const none = await a.client.get<Array<{ id: number }>>("/api/app/whatsapp/templates?search=zzz_no_such")
    expect(none.body.map((t) => t.id)).not.toContain(id)
  })

  it("refuses another tenant's update and delete", async () => {
    expect((await b.client.put(`/api/app/whatsapp/templates/${id}`, { category: "UTILITY", components: [{ type: "BODY", text: "x" }] })).status).toBe(404)
    expect((await b.client.delete(`/api/app/whatsapp/templates/${id}`)).status).toBe(404)
    expect(await db.whatsappTemplate.findUnique({ where: { id } })).toBeTruthy()
  })

  it("deletes the template", async () => {
    const res = await a.client.delete(`/api/app/whatsapp/templates/${id}`)
    expect([200, 204]).toContain(res.status)
    expect(await db.whatsappTemplate.findUnique({ where: { id } })).toBeNull()
  })
})

describe("auto-replies: payload kinds, schedule, partial update", () => {
  let id: number

  it("stores a template response with its full payload", async () => {
    const res = await a.client.post<{ id: number; response_kind: string; payload_json: Record<string, unknown> }>(
      "/api/app/whatsapp/auto-replies",
      {
        trigger_type: "out_of_hours",
        match_mode: "contains",
        response_kind: "template",
        payload_json: { template_name: "closed_notice", language: "en", components: [] },
        schedule_json: { days: [1, 2, 3, 4, 5], start: "09:00", end: "18:00", timezone: "UTC" },
        priority: 2,
      }
    )
    expect(res.status, res.text).toBe(201)
    expect(res.body.response_kind).toBe("template")
    expect(res.body.payload_json).toMatchObject({ template_name: "closed_notice", language: "en" })
    id = res.body.id
    const row = await db.whatsappAutoReply.findUnique({ where: { id } })
    expect(row?.schedule_json).toMatchObject({ start: "09:00", end: "18:00" })
  })

  it("inline toggle `{ enabled }` is a partial update that keeps payload + schedule", async () => {
    const res = await a.client.put<{ enabled: boolean; payload_json: Record<string, unknown>; priority: number }>(
      `/api/app/whatsapp/auto-replies/${id}`,
      { enabled: false }
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.enabled).toBe(false)
    expect(res.body.payload_json).toMatchObject({ template_name: "closed_notice" })
    expect(res.body.priority).toBe(2)
    const row = await db.whatsappAutoReply.findUnique({ where: { id } })
    expect(row?.schedule_json).toMatchObject({ timezone: "UTC" })
  })

  it("rejects an invalid regex keyword on create and on update", async () => {
    const created = await a.client.post<{ errors: { keywords: string[] } }>("/api/app/whatsapp/auto-replies", {
      trigger_type: "keyword",
      match_mode: "regex",
      keywords: ["^hi("],
      reply_text: "x",
    })
    expect(created.status).toBe(422)
    expect(created.body.errors.keywords[0]).toContain("^hi(")

    const kw = await a.client.post<{ id: number }>("/api/app/whatsapp/auto-replies", {
      trigger_type: "keyword",
      match_mode: "regex",
      keywords: ["^(hi|hello)$"],
      reply_text: "hey",
    })
    expect(kw.status).toBe(201)
    // Only keywords sent — still validated against the stored regex mode.
    const bad = await a.client.put(`/api/app/whatsapp/auto-replies/${kw.body.id}`, { keywords: ["(("] })
    expect(bad.status).toBe(422)
    await db.whatsappAutoReply.delete({ where: { id: kw.body.id } })
  })

  it("stores a media response", async () => {
    const res = await a.client.post<{ id: number; payload_json: Record<string, unknown> }>("/api/app/whatsapp/auto-replies", {
      trigger_type: "welcome",
      match_mode: "contains",
      response_kind: "media",
      payload_json: { media_type: "image", media_id: "12345", caption: "Welcome!" },
    })
    expect(res.status, res.text).toBe(201)
    expect(res.body.payload_json).toEqual({ media_type: "image", media_id: "12345", caption: "Welcome!" })
    await db.whatsappAutoReply.delete({ where: { id: res.body.id } })
  })

  it("refuses another tenant's toggle", async () => {
    expect((await b.client.put(`/api/app/whatsapp/auto-replies/${id}`, { enabled: true })).status).toBe(404)
  })
})

describe("widgets: working hours + allow-list preservation", () => {
  let id: number
  const hours = {
    enabled: true,
    timezone: "Europe/London",
    schedule: { mon: { enabled: true, open: "09:00", close: "17:00" }, sat: { enabled: false } },
  }

  it("requires display_phone", async () => {
    const res = await a.client.post<{ errors: Record<string, string[]> }>("/api/app/whatsapp/widgets", { name: "No phone" })
    expect(res.status).toBe(422)
    expect(res.body.errors.display_phone).toBeTruthy()
  })

  it("persists working_hours_json and allowed_domains", async () => {
    const res = await a.client.post<{ id: number; working_hours_json: unknown; allowed_domains: string[] }>(
      "/api/app/whatsapp/widgets",
      { name: "Hours", display_phone: "+15551230009", allowed_domains: ["example.com"], working_hours_json: hours }
    )
    expect(res.status, res.text).toBe(201)
    expect(res.body.working_hours_json).toMatchObject({ enabled: true, timezone: "Europe/London" })
    expect(res.body.allowed_domains).toEqual(["example.com"])
    id = res.body.id
  })

  it("an edit that omits allowed_domains and working_hours_json leaves both untouched", async () => {
    const res = await a.client.put<{ name: string; allowed_domains: string[]; working_hours_json: unknown }>(
      `/api/app/whatsapp/widgets/${id}`,
      { name: "Renamed", display_phone: "+15551230009", position: "bottom_left" }
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.name).toBe("Renamed")
    expect(res.body.allowed_domains).toEqual(["example.com"])
    expect(res.body.working_hours_json).toMatchObject({ enabled: true })
  })

  it("an explicit empty list clears the allow-list and null clears the hours", async () => {
    const res = await a.client.put<{ allowed_domains: string[]; working_hours_json: unknown }>(
      `/api/app/whatsapp/widgets/${id}`,
      { display_phone: "+15551230009", allowed_domains: [], working_hours_json: null }
    )
    expect(res.status, res.text).toBe(200)
    expect(res.body.allowed_domains).toEqual([])
    expect(res.body.working_hours_json).toBeNull()
  })
})

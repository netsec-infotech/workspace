import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { Client } from "../helpers/http"
import { db, uniq } from "../helpers/db"

/**
 * WhatsApp module — click-to-chat widgets (including the public, unauthenticated
 * embed endpoint and its domain allow-list), auto-replies and the template
 * endpoint's guard when no WABA is connected.
 */

let a: TestTenant
let b: TestTenant

beforeAll(async () => {
  a = await createTenant("wa-a")
  b = await createTenant("wa-b")
}, 60_000)

afterAll(async () => {
  for (const t of [a, b]) {
    if (!t) continue
    await db.whatsappWidget.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.whatsappAutoReply.deleteMany({ where: { workspace_id: t.workspaceId } })
    await db.whatsappTemplate.deleteMany({ where: { workspace_id: t.workspaceId } })
  }
  await a?.destroy()
  await b?.destroy()
})

describe("widgets CRUD", () => {
  let id: number
  let key: string

  it("creates a widget and mints a key", async () => {
    const res = await a.client.post<{ id: number; widget_key: string; position: string }>(
      "/api/app/whatsapp/widgets",
      { name: "Support", display_phone: "+15551230000", position: "bottom_left" }
    )
    expect(res.status, res.text).toBe(201)
    expect(res.body.widget_key).toBeTruthy()
    expect(res.body.position).toBe("bottom_left")
    id = res.body.id
    key = res.body.widget_key
  })

  it("applies the documented defaults", async () => {
    const res = await a.client.post<{ id: number; position: string; button_color: string }>(
      "/api/app/whatsapp/widgets",
      { name: "Defaults", display_phone: "+15551230001" }
    )
    expect(res.body.position).toBe("bottom_right")
    expect(res.body.button_color).toBe("#25D366")
    await db.whatsappWidget.delete({ where: { id: res.body.id } })
  })

  it("rejects an unknown position", async () => {
    const res = await a.client.post("/api/app/whatsapp/widgets", {
      display_phone: "+15551230002",
      position: "middle",
    })
    expect(res.status).toBe(422)
  })

  it("lists widgets", async () => {
    const res = await a.client.get<Array<{ id: number }>>("/api/app/whatsapp/widgets")
    expect(res.body.map((w) => w.id)).toContain(id)
  })

  it("does not expose widgets to another tenant", async () => {
    const res = await b.client.get<Array<{ id: number }>>("/api/app/whatsapp/widgets")
    expect(res.body.map((w) => w.id)).not.toContain(id)
  })

  it("refuses to delete another tenant's widget", async () => {
    const res = await b.client.delete(`/api/app/whatsapp/widgets/${id}`)
    expect([403, 404]).toContain(res.status)
    expect(await db.whatsappWidget.findUnique({ where: { id } })).toBeTruthy()
  })

  it("serves the public embed script for a valid key", async () => {
    const res = await new Client().request(`/widget/${key}.js`)
    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toMatch(/javascript/)
    expect(res.text.length).toBeGreaterThan(100)
  })

  it("serves the embed without the .js suffix too", async () => {
    const res = await new Client().request(`/widget/${key}`)
    expect(res.status).toBe(200)
  })

  it("404s an unknown widget key without leaking anything", async () => {
    const res = await new Client().request("/widget/does-not-exist.js")
    expect(res.status).toBe(404)
    expect(res.text).not.toMatch(/prisma|stack|Error:/i)
  })

  it("sets nosniff on the embed", async () => {
    const res = await new Client().request(`/widget/${key}.js`)
    expect(res.headers.get("x-content-type-options")).toBe("nosniff")
  })
})

describe("widget domain allow-list", () => {
  let key: string

  beforeAll(async () => {
    const res = await a.client.post<{ widget_key: string }>("/api/app/whatsapp/widgets", {
      name: "Gated",
      display_phone: "+15551230003",
      allowed_domains: ["example.com", "https://www.other.test/path"],
    })
    key = res.body.widget_key
  })

  const fetchWith = (referer?: string) =>
    new Client().request(`/widget/${key}.js`, referer ? { headers: { referer } } : {})

  it("allows an exact domain match", async () => {
    expect((await fetchWith("https://example.com/pricing")).status).toBe(200)
  })

  it("allows a subdomain of an allowed domain", async () => {
    expect((await fetchWith("https://shop.example.com/")).status).toBe(200)
  })

  it("ignores a www. prefix on both sides", async () => {
    expect((await fetchWith("https://www.example.com/")).status).toBe(200)
    expect((await fetchWith("https://other.test/")).status).toBe(200)
  })

  it("blocks a domain that is not on the list", async () => {
    const res = await fetchWith("https://evil.test/phish")
    expect(res.status).toBe(403)
  })

  it("blocks a look-alike suffix attack", async () => {
    // notexample.com must not match example.com.
    expect((await fetchWith("https://notexample.com/")).status).toBe(403)
  })

  it("serves when no Referer is sent (client-side check still applies)", async () => {
    const res = await fetchWith()
    expect(res.status).toBe(200)
    expect(res.text, "the served JS must carry the client-side gate").toContain("example.com")
  })

  it("treats an unparsable Referer as absent rather than crashing", async () => {
    const res = await fetchWith("not-a-url")
    expect(res.status).toBe(200)
  })
})

describe("widget embed escaping", () => {
  it("escapes markup and quotes from tenant-supplied strings", async () => {
    const created = await a.client.post<{ id: number; widget_key: string }>(
      "/api/app/whatsapp/widgets",
      {
        name: `</script><script>alert('xss')</script>`,
        display_phone: "+15551230004",
        agent_name: `Bobby "><img src=x onerror=alert(1)>`,
        greeting_message: "Line one\nLine two ' quote",
      }
    )
    expect(created.status).toBe(201)

    const res = await new Client().request(`/widget/${created.body.widget_key}.js`)
    expect(res.status).toBe(200)
    // A raw closing script tag would terminate the served script early.
    expect(res.text).not.toContain("</script>")
    // The injected markup goes through innerHTML, so the tag must arrive
    // entity-escaped rather than as a live element.
    expect(res.text).not.toContain("<img")
    expect(res.text).toContain("&lt;img")
    // A raw newline inside the generated single-quoted literal is a syntax
    // error; it must arrive as the two-character escape instead.
    expect(res.text).not.toContain("Line one\nLine two")
    expect(res.text).toContain("Line one\\nLine two")
    // The apostrophe must be escaped so it cannot close the literal early.
    expect(res.text).toContain("\\' quote")

    await db.whatsappWidget.delete({ where: { id: created.body.id } })
  })

  it("falls back to a safe colour when the stored value is not a hex colour", async () => {
    const widget = await db.whatsappWidget.create({
      data: {
        workspace_id: a.workspaceId,
        widget_key: uniq("k").slice(0, 32),
        // VarChar(16): the shortest value that would still break out of the
        // inline style if it were interpolated unchecked.
        button_color: "red;x:url(a)",
        agent_avatar_color: "#25D366",
        position: "bottom_right",
        allowed_domains: [] as never,
      },
    })
    const res = await new Client().request(`/widget/${widget.widget_key}.js`)
    expect(res.status).toBe(200)
    expect(res.text).not.toContain("red;x:url(a)")
    expect(res.text, "must fall back to the default brand colour").toContain("#25D366")
    await db.whatsappWidget.delete({ where: { id: widget.id } })
  })
})

describe("auto-replies", () => {
  let id: number

  it("creates a keyword auto-reply", async () => {
    const res = await a.client.post<{ id: number; trigger_type: string; match_mode: string }>(
      "/api/app/whatsapp/auto-replies",
      { trigger_type: "keyword", match_mode: "exact", keywords: ["hours", "open"], reply_text: "9-5" }
    )
    expect(res.status, res.text).toBe(201)
    expect(res.body.trigger_type).toBe("keyword")
    expect(res.body.match_mode).toBe("exact")
    id = res.body.id
  })

  it("stores the reply text in the payload", async () => {
    const row = await db.whatsappAutoReply.findUnique({ where: { id } })
    expect(row?.payload_json).toMatchObject({ text: "9-5" })
  })

  it("applies schema defaults", async () => {
    const res = await a.client.post<{ id: number; match_mode: string; enabled: boolean; priority: number }>(
      "/api/app/whatsapp/auto-replies",
      { reply_text: "hi" }
    )
    expect(res.body.match_mode).toBe("contains")
    expect(res.body.enabled).toBe(true)
    expect(res.body.priority).toBe(0)
    await db.whatsappAutoReply.delete({ where: { id: res.body.id } })
  })

  it("rejects an unknown trigger type", async () => {
    const res = await a.client.post("/api/app/whatsapp/auto-replies", { trigger_type: "telepathy" })
    expect(res.status).toBe(422)
  })

  // Evaluation order: the engine (and Laravel's index) walk rules by priority
  // ASC, so the list must show them in that same order.
  it("orders by priority ascending — the order rules are evaluated in", async () => {
    const late = await a.client.post<{ id: number }>("/api/app/whatsapp/auto-replies", {
      reply_text: "late",
      priority: 99,
    })
    const list = await a.client.get<Array<{ id: number; priority: number }>>(
      "/api/app/whatsapp/auto-replies"
    )
    const priorities = list.body.map((r) => r.priority)
    expect(priorities).toEqual([...priorities].sort((x, y) => x - y))
    expect(list.body[list.body.length - 1].id).toBe(late.body.id)
    await db.whatsappAutoReply.delete({ where: { id: late.body.id } })
  })

  it("does not leak across tenants", async () => {
    const res = await b.client.get<Array<{ id: number }>>("/api/app/whatsapp/auto-replies")
    expect(res.body.map((r) => r.id)).not.toContain(id)
  })

  it("deletes an auto-reply", async () => {
    const res = await a.client.delete(`/api/app/whatsapp/auto-replies/${id}`)
    expect([200, 204]).toContain(res.status)
  })
})

describe("templates", () => {
  it("refuses template creation before a WABA is connected, with a clear 422", async () => {
    const res = await a.client.post<{ message: string }>("/api/app/whatsapp/templates", {
      name: "order_update",
      language: "en_US",
      category: "UTILITY",
      components: [{ type: "BODY", text: "Your order shipped." }],
    })
    expect(res.status).toBe(422)
    expect(res.body.message).toMatch(/WhatsApp Business Account/i)
  })

  it("rejects an invalid template name before touching the database", async () => {
    const before = await db.whatsappTemplate.count({ where: { workspace_id: a.workspaceId } })
    const res = await a.client.post("/api/app/whatsapp/templates", {
      name: "Order Update",
      language: "en_US",
      category: "UTILITY",
      components: [{ type: "BODY", text: "x" }],
    })
    expect(res.status).toBe(422)
    expect(await db.whatsappTemplate.count({ where: { workspace_id: a.workspaceId } })).toBe(before)
  })

  it("rejects a payload with two BODY components", async () => {
    const res = await a.client.post("/api/app/whatsapp/templates", {
      name: "two_bodies",
      language: "en_US",
      category: "UTILITY",
      components: [
        { type: "BODY", text: "one" },
        { type: "BODY", text: "two" },
      ],
    })
    expect(res.status).toBe(422)
  })

  it("lists templates scoped to the workspace", async () => {
    const res = await a.client.get<Array<unknown>>("/api/app/whatsapp/templates")
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body)).toBe(true)
  })
})

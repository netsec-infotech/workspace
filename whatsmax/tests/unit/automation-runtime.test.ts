import { describe, it, expect } from "vitest"
import {
  normalizeEventPayload,
  messageBodyFrom,
  messageChannelFrom,
  contactIdFrom,
} from "@/modules/automation/event-payload"
import {
  normalizeTriggerType,
  toLaravelTriggerType,
  triggerTypeVariants,
  isMessageTrigger,
  isWebhookTrigger,
} from "@/modules/automation/trigger-types"
import { automationCreateSchema, automationUpdateSchema, automationGenerateSchema } from "@/modules/automation/schemas"
import { layoutGraph, normalise } from "@/modules/automation/services/workflow-generator"
import { escapeHtml, nl2brEscaped, renderAutomationEmail } from "@/modules/automation/services/email-layout"
import { assignBracketKey, parseWebhookBody, paramsToObject } from "@/modules/automation/webhook-input"
import { approvedFirst } from "@/modules/automation/services/automation-service"
import { formatDateTime, toDateTimeString } from "@/modules/automation/services/node-executors"
import { matchesKeywords } from "@/modules/automation/services/engine"

/**
 * Pure runtime helpers behind the automation trigger path: payload / trigger-type
 * normalisation (Laravel data compatibility), keyword matching, generated-graph
 * layout, email rendering and webhook input parsing.
 */

describe("event payload normalisation", () => {
  it("accepts text / message_body / body for the inbound message body", () => {
    expect(messageBodyFrom({ text: "hi" })).toBe("hi")
    expect(messageBodyFrom({ message_body: "hello" })).toBe("hello")
    expect(messageBodyFrom({ body: "hey" })).toBe("hey")
    expect(messageBodyFrom({ text: "first", message_body: "second" })).toBe("first")
    expect(messageBodyFrom({})).toBe("")
    expect(messageBodyFrom({ text: null, body: 42 })).toBe("42")
  })

  it("writes Laravel-shaped keys for message.received and leaves other events alone", () => {
    const out = normalizeEventPayload("message.received", {
      workspace_id: 1,
      contact_id: 2,
      message_id: 3,
      channel: "instagram",
      text: "Hello",
    })
    expect(out.message_body).toBe("Hello")
    expect(out.message_channel).toBe("instagram")
    expect(out.message_id).toBe(3)
    expect(out.text).toBe("Hello") // superset: the original keys survive

    const untouched = { workspace_id: 1, contact_id: 2, order_number: "42" }
    expect(normalizeEventPayload("order.placed", untouched)).toBe(untouched)
  })

  it("prefers explicit message_channel and reads messageId as a fallback", () => {
    const out = normalizeEventPayload("message.received", {
      channel: "whatsapp",
      message_channel: "sms",
      messageId: 9,
      text: "x",
    })
    expect(out.message_channel).toBe("sms")
    expect(out.message_id).toBe(9)
    expect(messageChannelFrom({})).toBeNull()
  })

  it("resolves the contact id, including contact.created's `id`", () => {
    expect(contactIdFrom("message.received", { contact_id: "7" })).toBe(7)
    expect(contactIdFrom("message.received", { contactId: 8 })).toBe(8)
    expect(contactIdFrom("contact.created", { id: 5 })).toBe(5)
    expect(contactIdFrom("order.placed", { id: 5 })).toBeNull()
    expect(contactIdFrom("message.received", { contact_id: 0 })).toBeNull()
    expect(contactIdFrom("message.received", { contact_id: "abc" })).toBeNull()
  })
})

describe("trigger-type normalisation", () => {
  it("maps Laravel's dotted names to the port's underscored values and back", () => {
    expect(normalizeTriggerType("message.received")).toBe("message_received")
    expect(normalizeTriggerType("webhook.received")).toBe("webhook")
    expect(normalizeTriggerType("contact.tag_added")).toBe("tag_added")
    expect(normalizeTriggerType("order.placed")).toBe("order_placed")
    expect(normalizeTriggerType("lead.won")).toBe("lead_won")
    expect(normalizeTriggerType("keyword")).toBe("keyword")
    expect(normalizeTriggerType(" cart.abandoned ")).toBe("cart_abandoned")
    expect(normalizeTriggerType(null)).toBeNull()
    expect(normalizeTriggerType(undefined)).toBeUndefined()

    expect(toLaravelTriggerType("message_received")).toBe("message.received")
    expect(toLaravelTriggerType("webhook")).toBe("webhook.received")
    expect(toLaravelTriggerType("keyword")).toBe("keyword")
  })

  it("lists every stored spelling for a WHERE IN clause", () => {
    const variants = triggerTypeVariants(["inbound_message", "message_received", "keyword"])
    expect(variants).toEqual(
      expect.arrayContaining(["inbound_message", "message_received", "keyword", "message.received"])
    )
    expect(variants).toHaveLength(4)
    expect(triggerTypeVariants(["webhook"])).toEqual(["webhook", "webhook.received"])
  })

  it("classifies message and webhook triggers in either spelling", () => {
    expect(isMessageTrigger("keyword")).toBe(true)
    expect(isMessageTrigger("message.received")).toBe(true)
    expect(isMessageTrigger("order_placed")).toBe(false)
    expect(isWebhookTrigger("webhook")).toBe(true)
    expect(isWebhookTrigger("webhook.received")).toBe(true)
    expect(isWebhookTrigger(null)).toBe(false)
  })

  it("is accepted by the create/update schemas and normalised on the way in", () => {
    const created = automationCreateSchema.parse({ name: "Legacy", trigger_type: "message.received" })
    expect(created.trigger_type).toBe("message_received")

    const updated = automationUpdateSchema.parse({ trigger_type: "webhook.received" })
    expect(updated.trigger_type).toBe("webhook")

    expect(automationUpdateSchema.safeParse({ trigger_type: "not.a.trigger" }).success).toBe(false)
    expect(automationCreateSchema.parse({ name: "x", trigger_type: "keyword" }).trigger_type).toBe("keyword")
  })

  it("generate schema: persist is optional and defaults to not persisting", () => {
    const parsed = automationGenerateSchema.parse({ prompt: "welcome new leads" })
    expect(parsed.persist ?? false).toBe(false)
    expect(automationGenerateSchema.parse({ prompt: "welcome new leads", persist: true }).persist).toBe(true)
  })
})

describe("keyword filter", () => {
  it("matches case-insensitively on any configured keyword and passes when none are set", () => {
    expect(matchesKeywords({ keywords: ["Hello", "price"] }, "well HELLO there")).toBe(true)
    expect(matchesKeywords({ keywords: ["Hello", "price"] }, "what is the PRICE?")).toBe(true)
    expect(matchesKeywords({ keywords: ["hello"] }, "bye")).toBe(false)
    expect(matchesKeywords({ keywords: [] }, "anything")).toBe(true)
    expect(matchesKeywords({}, "anything")).toBe(true)
    expect(matchesKeywords(null, "anything")).toBe(true)
    expect(matchesKeywords({ keywords: [""] }, "bye")).toBe(true) // PHP str_contains($s, "") is true
    expect(matchesKeywords({ keywords: ["  "] }, "bye")).toBe(false)
    expect(matchesKeywords({ keywords: ["hello"] }, "")).toBe(false)
  })
})

describe("generated graph layout", () => {
  it("lays nodes out top-down and spreads condition branches side by side", () => {
    const nodes = [
      { id: "trigger-1" },
      { id: "c1" },
      { id: "yes" },
      { id: "no" },
      { id: "end" },
      { id: "orphan" },
    ]
    const edges = [
      { from: "trigger-1", to: "c1" },
      { from: "c1", to: "yes" },
      { from: "c1", to: "no" },
      { from: "yes", to: "end" },
      { from: "no", to: "end" },
    ]
    layoutGraph(nodes as { id: string; position?: { x: number; y: number } }[], edges)
    const pos = Object.fromEntries(
      (nodes as { id: string; position?: { x: number; y: number } }[]).map((n) => [n.id, n.position])
    )
    expect(pos["trigger-1"]).toEqual({ x: 250, y: 50 })
    expect(pos.c1).toEqual({ x: 250, y: 200 })
    // Siblings on the same level are 280px apart, centred on x=250.
    expect(pos.yes).toEqual({ x: 110, y: 350 })
    expect(pos.no).toEqual({ x: 390, y: 350 })
    expect(pos.end).toEqual({ x: 250, y: 500 })
    // Unreachable nodes are stacked below everything else.
    expect(pos.orphan).toEqual({ x: 250, y: 650 })
  })

  it("normalise() positions every node, seeds the trigger and accepts dotted trigger types", () => {
    const graph = normalise({
      name: "Welcome",
      trigger_type: "message.received",
      nodes: [
        { id: "n1", type: "condition", config: { field: "message.body", operator: "contains", value: "hi" } },
        { id: "n2", type: "send_whatsapp", config: { body: "Hi!" } },
        { id: "n3", type: "add_tag", config: { tag: "lead" } },
      ],
      edges: [
        { from: "trigger-1", to: "n1" },
        { from: "n1", to: "n2", branch: "true" },
        { from: "n1", to: "n3", branch: "false" },
      ],
    })
    expect(graph.trigger_type).toBe("message_received")
    expect(graph.nodes[0]).toMatchObject({ id: "trigger-1", type: "trigger", position: { x: 250, y: 50 } })
    for (const n of graph.nodes) expect(n.position).toBeDefined()
    const byId = Object.fromEntries(graph.nodes.map((n) => [n.id, n.position!]))
    expect(byId.n2.y).toBe(byId.n3.y)
    expect(byId.n2.x).not.toBe(byId.n3.x)
  })
})

describe("automation email layout", () => {
  it("escapes HTML and turns newlines into <br> (nl2br(e($body)))", () => {
    expect(escapeHtml(`<b>"Tom" & 'Jerry'</b>`)).toBe("&lt;b&gt;&quot;Tom&quot; &amp; &#039;Jerry&#039;&lt;/b&gt;")
    expect(nl2brEscaped("line 1\nline 2\r\nline 3")).toBe("line 1<br />\nline 2<br />\r\nline 3")
  })

  it("wraps the body in the branded layout without letting tokens inject markup", () => {
    const html = renderAutomationEmail("Hi <script>alert(1)</script>\nWelcome!", {
      appName: "Acme & Co",
      appUrl: "https://acme.test",
      year: 2026,
    })
    expect(html).toContain("<!DOCTYPE html>")
    expect(html).not.toContain("<script>")
    expect(html).toContain("Hi &lt;script&gt;alert(1)&lt;/script&gt;<br />\nWelcome!")
    expect(html).toContain("Acme &amp; Co")
    expect(html).toContain('href="https://acme.test"')
    expect(html).toContain("&copy; 2026 Acme &amp; Co. All rights reserved.")
  })
})

describe("webhook input parsing ($request->all())", () => {
  it("parses JSON, form-encoded and bare bodies", () => {
    expect(parseWebhookBody("application/json", '{"a":1,"b":{"c":2}}')).toEqual({ a: 1, b: { c: 2 } })
    expect(parseWebhookBody("application/json; charset=utf-8", "[1,2]")).toEqual({})
    expect(parseWebhookBody("application/json", "not json")).toEqual({})
    expect(parseWebhookBody("application/x-www-form-urlencoded", "email=a%40b.c&plan=pro")).toEqual({
      email: "a@b.c",
      plan: "pro",
    })
    expect(parseWebhookBody("", '{"x":"y"}')).toEqual({ x: "y" })
    expect(parseWebhookBody("", "x=y&z=1")).toEqual({ x: "y", z: "1" })
    expect(parseWebhookBody("text/plain", "   ")).toEqual({})
  })

  it("expands PHP-style bracket keys and ignores prototype pollution", () => {
    const out = paramsToObject(
      new URLSearchParams("user[name]=Ann&user[tags][]=a&user[tags][]=b&plain=1&__proto__[x]=1")
    )
    expect(out).toEqual({ user: { name: "Ann", tags: ["a", "b"] }, plain: "1" })
    expect(({} as Record<string, unknown>).x).toBeUndefined()

    const target: Record<string, unknown> = {}
    assignBracketKey(target, "a[b][c]", "v")
    assignBracketKey(target, "a[b][d]", "w")
    assignBracketKey(target, "weird[", "kept")
    expect(target).toEqual({ a: { b: { c: "v", d: "w" } }, "weird[": "kept" })
  })
})

describe("builder resources", () => {
  it("lists approved templates first, keeping name order inside each bucket", () => {
    const rows = [
      { name: "a", status: "PENDING" },
      { name: "b", status: "APPROVED" },
      { name: "c", status: "REJECTED" },
      { name: "d", status: "APPROVED" },
    ]
    expect(approvedFirst(rows).map((r) => r.name)).toEqual(["b", "d", "a", "c"])
  })
})

describe("appointment date formatting", () => {
  it("matches Carbon's M j, Y g:i A / M j, g:i A / toDateTimeString", () => {
    const d = new Date(2026, 8, 5, 15, 7, 9) // local wall clock, like Carbon::parse
    expect(formatDateTime(d, true)).toBe("Sep 5, 2026 3:07 PM")
    expect(formatDateTime(d, false)).toBe("Sep 5, 3:07 PM")
    expect(formatDateTime(new Date(2026, 0, 1, 0, 0, 0), true)).toBe("Jan 1, 2026 12:00 AM")
    expect(formatDateTime(new Date(2026, 11, 31, 12, 30, 0), false)).toBe("Dec 31, 12:30 PM")
    expect(toDateTimeString(d)).toBe("2026-09-05 15:07:09")
  })
})

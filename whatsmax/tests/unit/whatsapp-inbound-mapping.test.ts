import { describe, it, expect } from "vitest"
import {
  mapInboundType,
  extractInboundBody,
  inboundSentAt,
  mapStatus,
  shouldApplyStatus,
  buildRecipientPatch,
  entryEventKey,
  safeEqual,
} from "@/modules/whatsapp/services/inbound-mapping"

/**
 * Pure mapping logic of the WhatsApp inbound processor — port of the guards
 * in WhatsappDriver::processInboundMessage / processStatusUpdate and
 * WhatsappWebhookController::entryEventKey.
 */

describe("whatsapp/mapInboundType", () => {
  it("keeps every real inbound type instead of coercing to text", () => {
    for (const t of ["sticker", "contacts", "interactive", "reaction", "order", "poll", "event", "unsupported", "location", "audio"]) {
      expect(mapInboundType(t)).toBe(t)
    }
  })

  it("maps unknown types to unsupported and a missing type to text", () => {
    expect(mapInboundType("hologram")).toBe("unsupported")
    expect(mapInboundType("button")).toBe("unsupported")
    expect(mapInboundType(undefined)).toBe("text")
    expect(mapInboundType("")).toBe("text")
  })
})

describe("whatsapp/extractInboundBody", () => {
  it("uses the text body, button text and interactive reply titles", () => {
    expect(extractInboundBody({ type: "text", text: { body: "hi" } })).toBe("hi")
    expect(extractInboundBody({ type: "button", button: { text: "Yes" } })).toBe("Yes")
    expect(
      extractInboundBody({ type: "interactive", interactive: { button_reply: { id: "b1", title: "Track" } } })
    ).toBe("Track")
    expect(
      extractInboundBody({ type: "interactive", interactive: { list_reply: { id: "l1", title: "Small" } } })
    ).toBe("Small")
  })

  it("prefers a media caption and falls back to the Laravel labels", () => {
    expect(extractInboundBody({ type: "image", image: { id: "1", caption: "look" } })).toBe("look")
    expect(extractInboundBody({ type: "image", image: { id: "1" } })).toBe("🖼 Image")
    expect(extractInboundBody({ type: "video", video: { id: "1" } })).toBe("🎬 Video")
    expect(extractInboundBody({ type: "audio", audio: { id: "1" } })).toBe("🎤 Audio")
    expect(extractInboundBody({ type: "sticker", sticker: { id: "1" } })).toBe("😊 Sticker")
    expect(extractInboundBody({ type: "document", document: { id: "1", filename: "invoice.pdf" } })).toBe(
      "📄 invoice.pdf"
    )
    expect(extractInboundBody({ type: "document", document: { id: "1" } })).toBe("📄 Document")
  })

  it("describes locations, contacts, polls, events and reactions", () => {
    expect(
      extractInboundBody({ type: "location", location: { name: "HQ", address: "1 Main St", latitude: 1.5, longitude: 2 } })
    ).toBe("HQ, 1 Main St, 1.5,2")
    expect(extractInboundBody({ type: "location", location: {} })).toBe("📍 Location")
    expect(
      extractInboundBody({ type: "contacts", contacts: [{ name: { formatted_name: "Ada Lovelace" } }] })
    ).toBe("👤 Ada Lovelace")
    expect(extractInboundBody({ type: "contacts", contacts: [] })).toBe("👤 Contact")
    expect(extractInboundBody({ type: "poll", poll: { question: "Lunch?" } })).toBe("📊 Lunch?")
    expect(extractInboundBody({ type: "event", event: { name: "Launch" } })).toBe("📅 Launch")
    expect(extractInboundBody({ type: "reaction", reaction: { emoji: "❤️" } })).toBe("❤️")
    expect(extractInboundBody({ type: "reaction", reaction: {} })).toBe("👍")
  })

  it("falls back to the first error title for unsupported payloads", () => {
    expect(
      extractInboundBody({ type: "unsupported", errors: [{ code: 131051, title: "Message type unknown" }] })
    ).toBe("Message type unknown")
    expect(extractInboundBody({ type: "unsupported" })).toBe("")
  })
})

describe("whatsapp/inboundSentAt", () => {
  it("uses Meta's unix-seconds timestamp", () => {
    expect(inboundSentAt({ timestamp: "1700000000" }).toISOString()).toBe("2023-11-14T22:13:20.000Z")
    expect(inboundSentAt({ timestamp: 1700000000 }).getTime()).toBe(1700000000000)
  })

  it("falls back to now for a missing or garbage timestamp", () => {
    const now = new Date("2026-01-01T00:00:00Z")
    expect(inboundSentAt({}, now)).toBe(now)
    expect(inboundSentAt({ timestamp: "soon" }, now)).toBe(now)
    expect(inboundSentAt({ timestamp: "0" }, now)).toBe(now)
  })
})

describe("whatsapp/status priority", () => {
  it("maps only the four Meta statuses", () => {
    expect(mapStatus("sent")).toBe("sent")
    expect(mapStatus("delivered")).toBe("delivered")
    expect(mapStatus("read")).toBe("read")
    expect(mapStatus("failed")).toBe("failed")
    expect(mapStatus("warning")).toBeNull()
    expect(mapStatus(undefined)).toBeNull()
  })

  it("never downgrades (a late `sent`/`delivered` cannot overwrite `read`)", () => {
    expect(shouldApplyStatus("read", "delivered")).toBe(false)
    expect(shouldApplyStatus("read", "sent")).toBe(false)
    expect(shouldApplyStatus("delivered", "sent")).toBe(false)
    expect(shouldApplyStatus("failed", "read")).toBe(false)
  })

  it("allows forward moves, equal statuses and any move from queued/unknown", () => {
    expect(shouldApplyStatus("queued", "sent")).toBe(true)
    expect(shouldApplyStatus("sent", "delivered")).toBe(true)
    expect(shouldApplyStatus("delivered", "read")).toBe(true)
    expect(shouldApplyStatus("read", "read")).toBe(true)
    expect(shouldApplyStatus("delivered", "failed")).toBe(true)
    expect(shouldApplyStatus(null, "sent")).toBe(true)
  })
})

describe("whatsapp/buildRecipientPatch (campaign_recipients)", () => {
  const now = new Date("2026-05-01T10:00:00Z")
  const fresh = { status: "queued", sent_at: null, delivered_at: null, read_at: null }

  it("returns null for a downgrade", () => {
    expect(buildRecipientPatch({ ...fresh, status: "read" }, "delivered", { id: "w", status: "delivered" }, now)).toBeNull()
  })

  it("stamps sent_at once", () => {
    expect(buildRecipientPatch(fresh, "sent", { id: "w", status: "sent" }, now)).toEqual({ status: "sent", sent_at: now })
    const earlier = new Date("2026-05-01T09:00:00Z")
    expect(buildRecipientPatch({ ...fresh, sent_at: earlier }, "sent", { id: "w", status: "sent" }, now)).toEqual({
      status: "sent",
    })
  })

  it("back-fills skipped transitions when `read` arrives without `delivered`", () => {
    expect(buildRecipientPatch(fresh, "read", { id: "w", status: "read" }, now)).toEqual({
      status: "read",
      sent_at: now,
      delivered_at: now,
      read_at: now,
    })
    const sentAt = new Date("2026-05-01T09:00:00Z")
    expect(
      buildRecipientPatch({ ...fresh, status: "sent", sent_at: sentAt }, "delivered", { id: "w", status: "delivered" }, now)
    ).toEqual({ status: "delivered", delivered_at: now })
  })

  it("records the Meta error title (then message, then unknown) on failure, capped at 512", () => {
    expect(
      buildRecipientPatch(fresh, "failed", { id: "w", status: "failed", errors: [{ title: "Re-engagement", message: "x" }] }, now)
    ).toEqual({ status: "failed", failed_reason: "Re-engagement" })
    expect(
      buildRecipientPatch(fresh, "failed", { id: "w", status: "failed", errors: [{ message: "Boom" }] }, now)
    ).toEqual({ status: "failed", failed_reason: "Boom" })
    expect(buildRecipientPatch(fresh, "failed", { id: "w", status: "failed" }, now)).toEqual({
      status: "failed",
      failed_reason: "unknown",
    })
    const long = "x".repeat(700)
    expect(
      buildRecipientPatch(fresh, "failed", { id: "w", status: "failed", errors: [{ title: long }] }, now)?.failed_reason
    ).toHaveLength(512)
  })
})

describe("whatsapp/entryEventKey", () => {
  const entry = (value: Record<string, unknown>, id = "WABA1") => ({ id, changes: [{ field: "messages", value }] })

  it("keys on message ids, not the (constant) WABA entry id", () => {
    const a = entryEventKey(entry({ messages: [{ id: "wamid.1" }] }))
    const b = entryEventKey(entry({ messages: [{ id: "wamid.2" }] }))
    const aAgain = entryEventKey(entry({ messages: [{ id: "wamid.1" }] }, "OTHER-WABA"))
    expect(a).toBeTruthy()
    expect(a).not.toBe(b)
    expect(a).toBe(aAgain)
  })

  it("keys each status transition separately so sent → delivered → read all process", () => {
    const sent = entryEventKey(entry({ statuses: [{ id: "wamid.1", status: "sent" }] }))
    const delivered = entryEventKey(entry({ statuses: [{ id: "wamid.1", status: "delivered" }] }))
    expect(sent).not.toBe(delivered)
    expect(entryEventKey(entry({ statuses: [{ id: "wamid.1", status: "sent" }] }))).toBe(sent)
  })

  it("is order-independent for the same set of events", () => {
    const x = entryEventKey(entry({ messages: [{ id: "a" }, { id: "b" }] }))
    const y = entryEventKey(entry({ messages: [{ id: "b" }, { id: "a" }] }))
    expect(x).toBe(y)
  })

  it("hashes non-message changes (namespaced by WABA) and fails open for empty entries", () => {
    const tpl = { id: "WABA1", changes: [{ field: "message_template_status_update", value: { event: "APPROVED" } }] }
    const key = entryEventKey(tpl)
    expect(key).toMatch(/^WABA1:[0-9a-f]{64}$/)
    expect(key!.length).toBeLessThanOrEqual(128)
    expect(entryEventKey({ id: "WABA1", changes: [] })).toBeNull()
    expect(entryEventKey({ id: "WABA1" })).toBeNull()
  })
})

describe("whatsapp/safeEqual", () => {
  it("compares strings in constant time semantics", () => {
    expect(safeEqual("token", "token")).toBe(true)
    expect(safeEqual("token", "tokem")).toBe(false)
    expect(safeEqual("token", "toke")).toBe(false)
    expect(safeEqual(null, "x")).toBe(false)
    expect(safeEqual("x", undefined)).toBe(false)
  })
})

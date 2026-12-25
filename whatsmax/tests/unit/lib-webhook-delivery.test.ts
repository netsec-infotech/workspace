import { describe, it, expect } from "vitest"
import crypto from "node:crypto"
import {
  webhookSignature,
  generateWebhookSecret,
  isDeliverableWebhookEvent,
  buildWebhookPayload,
  DELIVERABLE_WEBHOOK_EVENTS,
  WEBHOOK_TEST_EVENT,
} from "@/lib/webhook-delivery"
import { WEBHOOK_EVENTS, isAcceptedWebhookEvent, isValidAbility, TOKEN_ABILITIES } from "@/modules/developer/constants"

describe("outbound webhook signing", () => {
  it("signs `{t}.{body}` with HMAC-SHA256 like WebhookEndpoint::signature()", () => {
    const secret = "whsec_test"
    const body = JSON.stringify({ event: "test.ping", timestamp: "2026-01-01T00:00:00+00:00" })
    const sig = webhookSignature(secret, body, 1_700_000_000)
    const expected = crypto.createHmac("sha256", secret).update(`1700000000.${body}`).digest("hex")
    expect(sig).toBe(`t=1700000000,v1=${expected}`)
  })

  it("generates `whsec_` + 48 alphanumeric characters (WebhookEndpoint::generateSecret)", () => {
    const seen = new Set<string>()
    for (let i = 0; i < 20; i++) {
      const s = generateWebhookSecret()
      expect(s).toMatch(/^whsec_[A-Za-z0-9]{48}$/)
      seen.add(s)
    }
    expect(seen.size).toBe(20)
  })
})

describe("outbound webhook event catalogue", () => {
  it("is the DispatchOutboundWebhookListener list, shared by the UI, the app API and v1", () => {
    expect([...DELIVERABLE_WEBHOOK_EVENTS].sort()).toEqual(
      ["campaign.completed", "contact.created", "message.received"].sort()
    )
    expect([...WEBHOOK_EVENTS].sort()).toEqual([...DELIVERABLE_WEBHOOK_EVENTS].sort())
    expect(WEBHOOK_TEST_EVENT).toBe("test.ping")
  })

  it("never delivers internal bus events", async () => {
    for (const ev of ["order.placed", "cart.abandoned", "lead.won", "user.registered", "campaign.sent", "subscription.started", "test.ping"]) {
      expect(isDeliverableWebhookEvent(ev), ev).toBe(false)
      expect(await buildWebhookPayload(ev, { workspace_id: 1, id: 1 }), ev).toBeNull()
    }
  })

  it("refuses to build a payload without a workspace (tenant isolation)", async () => {
    expect(await buildWebhookPayload("contact.created", { id: 1 })).toBeNull()
    expect(await buildWebhookPayload("message.received", { workspace_id: 1 })).toBeNull()
  })

  it("accepts the legacy v1 event names on input without advertising them", () => {
    for (const ev of ["contact.updated", "message.sent", "automation.run.completed"]) {
      expect(isAcceptedWebhookEvent(ev)).toBe(true)
      expect((WEBHOOK_EVENTS as readonly string[]).includes(ev)).toBe(false)
    }
    expect(isAcceptedWebhookEvent("order.placed")).toBe(false)
  })
})

describe("token abilities (ApiAbilities::all())", () => {
  it("validates against the allow-list plus the wildcard", () => {
    expect(TOKEN_ABILITIES).toEqual([
      "contacts:read", "contacts:write", "campaigns:read", "campaigns:write", "messages:write",
      "conversations:read", "webhooks:write", "ai:read", "ai:write", "automations:write",
      "social:write", "analytics:read",
    ])
    expect(isValidAbility("*")).toBe(true)
    expect(isValidAbility("contacts:read")).toBe(true)
    expect(isValidAbility("admin:everything")).toBe(false)
    expect(isValidAbility(42)).toBe(false)
  })
})

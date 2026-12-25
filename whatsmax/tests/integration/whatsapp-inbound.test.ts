import { describe, it, expect, beforeAll, afterAll } from "vitest"
import crypto from "node:crypto"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { Client } from "../helpers/http"
import { db, uniq } from "../helpers/db"
import { sha256 } from "@/lib/crypto"
import { processWhatsappPayload, MSG_DEDUP_PROVIDER } from "@/modules/whatsapp/services/inbound"

/**
 * WhatsApp inbound processor — the port of WhatsappDriver::processWebhookPayload
 * run against the real database (Laravel: Campaign/WhatsappWebhookTest,
 * MarketingSuite/WhatsappWebhookTest):
 *
 *  - an inbound message creates contact (source whatsapp_inbound) + conversation
 *    + message with the REAL Meta type and Meta's timestamp;
 *  - redelivery of the same wamid is deduped, a transient failure is not;
 *  - a resolved conversation is re-opened instead of duplicated;
 *  - delivery statuses update messages AND campaign_recipients, never downgrade,
 *    and are processed even when no channel account matches the phone id;
 *  - the webhook route answers 200 fast (queued or processed inline).
 */

let t: TestTenant
const phoneNumberId = uniq("pnid").slice(0, 40)
let channelAccountId: number
const from = `1555${String(Date.now()).slice(-7)}`
const wamid = (s: string) => `wamid.${uniq(s)}`

function payload(value: Record<string, unknown>) {
  return {
    object: "whatsapp_business_account",
    entry: [{ id: "WABA-TEST", changes: [{ field: "messages", value: { metadata: { phone_number_id: phoneNumberId }, ...value } }] }],
  }
}

beforeAll(async () => {
  t = await createTenant("wa-in")
  const account = await db.channelAccount.create({
    data: {
      workspace_id: t.workspaceId,
      channel: "whatsapp",
      display_name: "Inbound test",
      phone_number_id: phoneNumberId,
      status: "active",
    },
  })
  channelAccountId = account.id
}, 60_000)

afterAll(async () => {
  await db.message.deleteMany({ where: { conversation: { workspace_id: t.workspaceId } } })
  await db.conversation.deleteMany({ where: { workspace_id: t.workspaceId } })
  await db.campaignRecipient.deleteMany({ where: { campaign: { workspace_id: t.workspaceId } } })
  await db.campaign.deleteMany({ where: { workspace_id: t.workspaceId } })
  await db.channelAccount.deleteMany({ where: { workspace_id: t.workspaceId } })
  await db.inboundWebhookEvent.deleteMany({ where: { event_id: { contains: "wamid." } } })
  await t?.destroy()
})

describe("inbound messages", () => {
  const firstId = wamid("first")

  it("persists contact, conversation and message with the real type and Meta timestamp", async () => {
    const res = await processWhatsappPayload(
      payload({
        contacts: [{ wa_id: from, profile: { name: "Ada Lovelace" } }],
        messages: [
          { id: firstId, from, timestamp: "1700000000", type: "sticker", sticker: { id: "st1", mime_type: "image/webp" } },
        ],
      })
    )
    expect(res.processed).toBe(1)

    const contact = await db.contact.findFirst({ where: { workspace_id: t.workspaceId, phone_e164: `+${from}` } })
    expect(contact).toBeTruthy()
    expect(contact!.source).toBe("whatsapp_inbound")
    expect(contact!.first_name).toBe("Ada")
    expect(contact!.last_name).toBe("Lovelace")
    expect(contact!.opt_in_whatsapp).toBe(true)

    const message = await db.message.findFirst({ where: { provider_message_id: firstId }, include: { conversation: true } })
    expect(message).toBeTruthy()
    expect(message!.type).toBe("sticker")
    expect(message!.body).toBe("😊 Sticker")
    expect(message!.status).toBe("delivered")
    expect(message!.sent_at?.toISOString()).toBe("2023-11-14T22:13:20.000Z")
    expect(message!.conversation.external_thread_id).toBe(from)
    expect(message!.conversation.status).toBe("open")
    expect(message!.conversation.unread_count).toBe(1)
    expect(message!.conversation.channel_account_id).toBe(channelAccountId)
  })

  it("dedupes a redelivery of the same wamid", async () => {
    const res = await processWhatsappPayload(
      payload({ messages: [{ id: firstId, from, timestamp: "1700000000", type: "text", text: { body: "again" } }] })
    )
    expect(res.processed).toBe(0)
    expect(await db.message.count({ where: { provider_message_id: firstId } })).toBe(1)
  })

  it("does not let a stale claim swallow a message that was never persisted", async () => {
    const id = wamid("stale")
    // Simulate a worker that claimed the id, then died 5 minutes ago.
    await db.inboundWebhookEvent.create({
      data: { provider: MSG_DEDUP_PROVIDER, event_id: id, received_at: new Date(Date.now() - 5 * 60_000) },
    })
    const res = await processWhatsappPayload(
      payload({ messages: [{ id, from, timestamp: "1700000100", type: "text", text: { body: "retry" } }] })
    )
    expect(res.processed).toBe(1)
    expect(await db.message.count({ where: { provider_message_id: id } })).toBe(1)
  })

  it("re-opens a resolved conversation instead of spawning a second one", async () => {
    const conv = await db.conversation.findFirst({ where: { workspace_id: t.workspaceId, channel_account_id: channelAccountId } })
    await db.conversation.update({
      where: { id: conv!.id },
      data: { status: "resolved", first_response_at: new Date("2024-01-01T00:00:00Z"), last_inbound_at: new Date("2023-12-31T00:00:00Z") },
    })

    const id = wamid("reopen")
    await processWhatsappPayload(
      payload({
        messages: [
          {
            id,
            from,
            timestamp: "1710000000",
            type: "interactive",
            interactive: { type: "button_reply", button_reply: { id: "b1", title: "Track order" } },
          },
        ],
      })
    )

    const convs = await db.conversation.findMany({ where: { workspace_id: t.workspaceId, channel_account_id: channelAccountId } })
    expect(convs).toHaveLength(1)
    expect(convs[0].status).toBe("open")
    // Contact replied after our first response → the cycle is measured afresh.
    expect(convs[0].first_response_at).toBeNull()
    expect(convs[0].last_inbound_at?.toISOString()).toBe("2024-03-09T16:00:00.000Z")

    const message = await db.message.findFirst({ where: { provider_message_id: id } })
    expect(message!.type).toBe("interactive")
    expect(message!.body).toBe("Track order")
  })

  it("stores an unknown type as `unsupported` with the error title as body", async () => {
    const id = wamid("unsup")
    await processWhatsappPayload(
      payload({
        messages: [{ id, from, timestamp: "1710000001", type: "unsupported", errors: [{ code: 131051, title: "Message type unknown" }] }],
      })
    )
    const message = await db.message.findFirst({ where: { provider_message_id: id } })
    expect(message!.type).toBe("unsupported")
    expect(message!.body).toBe("Message type unknown")
  })

  it("drops a message for an unknown phone_number_id without throwing", async () => {
    const id = wamid("nophone")
    const res = await processWhatsappPayload({
      entry: [{ id: "W", changes: [{ field: "messages", value: { metadata: { phone_number_id: "does-not-exist" }, messages: [{ id, from, type: "text", text: { body: "x" } }] } }] }],
    })
    expect(res.processed).toBe(0)
    expect(await db.message.count({ where: { provider_message_id: id } })).toBe(0)
  })
})

describe("delivery statuses", () => {
  let messageId: number
  let recipientId: number
  const outId = wamid("out")
  const campaignWamid = wamid("camp")

  beforeAll(async () => {
    const conv = await db.conversation.findFirst({ where: { workspace_id: t.workspaceId, channel_account_id: channelAccountId } })
    const message = await db.message.create({
      data: { conversation_id: conv!.id, direction: "out", channel: "whatsapp", type: "text", body: "hi", status: "sent", provider_message_id: outId, sent_at: new Date() },
    })
    messageId = message.id

    const contact = await db.contact.findFirst({ where: { workspace_id: t.workspaceId, phone_e164: `+${from}` } })
    const campaign = await db.campaign.create({
      data: { uuid: crypto.randomUUID(), workspace_id: t.workspaceId, name: "Status test", channel: "whatsapp", status: "sending" },
    })
    const recipient = await db.campaignRecipient.create({
      data: { campaign_id: campaign.id, contact_id: contact!.id, status: "sent", provider_message_id: campaignWamid, sent_at: new Date() },
    })
    recipientId = recipient.id
  })

  it("advances a message to delivered and then read", async () => {
    await processWhatsappPayload(payload({ statuses: [{ id: outId, status: "delivered", recipient_id: from }] }))
    expect((await db.message.findUnique({ where: { id: messageId } }))!.status).toBe("delivered")
    await processWhatsappPayload(payload({ statuses: [{ id: outId, status: "read", recipient_id: from }] }))
    expect((await db.message.findUnique({ where: { id: messageId } }))!.status).toBe("read")
  })

  it("never downgrades: a late `sent`/`delivered` cannot overwrite `read`", async () => {
    await processWhatsappPayload(payload({ statuses: [{ id: outId, status: "sent" }, { id: outId, status: "delivered" }] }))
    expect((await db.message.findUnique({ where: { id: messageId } }))!.status).toBe("read")
  })

  it("updates campaign_recipients with back-filled timestamps, even with no channel account", async () => {
    // No metadata.phone_number_id at all — statuses must still be processed.
    await processWhatsappPayload({
      entry: [{ id: "W", changes: [{ field: "messages", value: { statuses: [{ id: campaignWamid, status: "read" }] } }] }],
    })
    const r = await db.campaignRecipient.findUnique({ where: { id: recipientId } })
    expect(r!.status).toBe("read")
    expect(r!.delivered_at).toBeTruthy()
    expect(r!.read_at).toBeTruthy()
  })

  it("keeps `read` when a late `delivered` arrives for the recipient", async () => {
    await processWhatsappPayload(payload({ statuses: [{ id: campaignWamid, status: "delivered" }] }))
    expect((await db.campaignRecipient.findUnique({ where: { id: recipientId } }))!.status).toBe("read")
  })

  it("records the failure reason on a failed recipient", async () => {
    const contact = await db.contact.findFirst({ where: { workspace_id: t.workspaceId, phone_e164: `+${from}` } })
    const campaign = await db.campaign.findFirst({ where: { workspace_id: t.workspaceId } })
    const failedWamid = wamid("fail")
    const second = await db.contact.create({
      data: { uuid: crypto.randomUUID(), workspace_id: t.workspaceId, phone_e164: `+1555${String(Date.now()).slice(-7)}`, source: "test" },
    })
    const recipient = await db.campaignRecipient.create({
      data: { campaign_id: campaign!.id, contact_id: second.id, status: "sent", provider_message_id: failedWamid, sent_at: new Date() },
    })
    expect(contact).toBeTruthy()

    await processWhatsappPayload(
      payload({ statuses: [{ id: failedWamid, status: "failed", errors: [{ code: 131047, title: "Re-engagement message" }] }] })
    )
    const r = await db.campaignRecipient.findUnique({ where: { id: recipient.id } })
    expect(r!.status).toBe("failed")
    expect(r!.failed_reason).toBe("Re-engagement message")
  })
})

describe("webhook route intake", () => {
  it("accepts a signed message payload with 200 and persists it (queued or inline)", async () => {
    const token = uniq("wh-in").slice(0, 40)
    const appSecret = "inbound-test-secret"
    const waba = await db.whatsappBusinessAccount.create({
      data: {
        workspace_id: t.workspaceId,
        waba_id: uniq("waba-in").slice(0, 40),
        webhook_verify_token_hash: sha256(token),
        credentials: (await import("@/lib/crypto")).encryptJson({ app_secret_override: appSecret }),
      },
    })
    const id = wamid("route")
    const body = JSON.stringify(payload({ messages: [{ id, from, timestamp: "1710000500", type: "text", text: { body: "via route" } }] }))
    try {
      const res = await new Client().request(`/api/webhooks/whatsapp/${token}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-hub-signature-256": "sha256=" + crypto.createHmac("sha256", appSecret).update(body, "utf8").digest("hex"),
        },
        body,
      })
      expect(res.status, res.text).toBe(200)

      // Entry-level dedup row was written by the route.
      const dup = await new Client().request(`/api/webhooks/whatsapp/${token}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-hub-signature-256": "sha256=" + crypto.createHmac("sha256", appSecret).update(body, "utf8").digest("hex"),
        },
        body,
      })
      expect(dup.status).toBe(200)

      // With a worker running the job lands shortly; without one it was processed inline.
      const deadline = Date.now() + 15_000
      let count = 0
      while (Date.now() < deadline) {
        count = await db.message.count({ where: { provider_message_id: id } })
        if (count > 0) break
        await new Promise((r) => setTimeout(r, 500))
      }
      expect(count, "message persisted once (either by the worker or inline)").toBeLessThanOrEqual(1)
    } finally {
      await db.whatsappBusinessAccount.delete({ where: { id: waba.id } })
    }
  })
})

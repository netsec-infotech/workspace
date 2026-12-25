import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createTenant, type TestTenant } from "../helpers/tenant"
import { db, uniq } from "../helpers/db"
import { encryptJson, sha256 } from "@/lib/crypto"
import { wechatSignature } from "@/modules/wechat/services/wechat-crypto"
import { processWechatMessage } from "@/modules/wechat/services/wechat-inbound"
import { GET, POST } from "@/app/api/webhooks/wechat/[token]/route"

/**
 * WeChat Official Account inbox path, run against the real database:
 *
 *  - an inbound text creates contact (source wechat, keyed on the OpenID) +
 *    conversation (external_thread_id = OpenID, the reply address) + message;
 *  - a redelivery of the same MsgId is deduped, and an event redelivery is too;
 *  - a subscribe event lands in the thread but is not counted as customer words;
 *  - an unsubscribe does not bump the unread badge;
 *  - the callback route rejects an unknown token and a forged signature, and the
 *    console's URL-verification GET flips the account to active.
 *
 * The channel account deliberately stores NO app_secret: every WeChat API call
 * (profile lookup, media download) needs one, so leaving it out keeps this test
 * offline without mocking anything.
 */

let t: TestTenant
let accountId: number
const appId = uniq("wx").slice(0, 32)
const verifyToken = uniq("tok").slice(0, 32)
const webhookToken = uniq("route").slice(0, 40)
const openId = uniq("oUser").slice(0, 40)

const ctx = (token: string) => ({ params: Promise.resolve({ token }) })

function xml(fields: Record<string, string>): string {
  const body = Object.entries(fields)
    .map(([k, v]) => `<${k}><![CDATA[${v}]]></${k}>`)
    .join("")
  return `<xml>${body}</xml>`
}

/** A signed callback POST, the way WeChat sends one in plain mode. */
function signedPost(body: string, token = webhookToken, signWith = verifyToken): Request {
  const timestamp = String(Math.floor(Date.now() / 1000))
  const nonce = "nonce-test"
  const signature = wechatSignature([signWith, timestamp, nonce])
  const url = `http://127.0.0.1:3000/api/webhooks/wechat/${token}?signature=${signature}&timestamp=${timestamp}&nonce=${nonce}`
  return new Request(url, { method: "POST", body })
}

beforeAll(async () => {
  t = await createTenant("wechat")
  const account = await db.channelAccount.create({
    data: {
      workspace_id: t.workspaceId,
      channel: "wechat",
      provider: "wechat",
      display_name: "WeChat test",
      business_account_id: appId,
      credentials: encryptJson({ app_id: appId, verify_token: verifyToken }),
      status: "inactive",
      meta_json: {
        webhook_token_hash: sha256(webhookToken),
        webhook_url: `http://127.0.0.1:3000/api/webhooks/wechat/${webhookToken}`,
        encrypt_mode: "plain",
      },
    },
  })
  accountId = account.id
}, 60_000)

afterAll(async () => {
  await db.message.deleteMany({ where: { conversation: { workspace_id: t.workspaceId } } })
  await db.conversation.deleteMany({ where: { workspace_id: t.workspaceId } })
  await db.channelAccount.deleteMany({ where: { workspace_id: t.workspaceId } })
  await db.inboundWebhookEvent.deleteMany({
    where: { provider: "wechat", event_id: { contains: openId } },
  })
  await db.inboundWebhookEvent.deleteMany({
    where: { provider: "wechat", event_id: { startsWith: "msg:wechat-" } },
  })
  await t?.destroy()
})

describe("inbound message", () => {
  const msgId = `wechat-${Date.now()}`

  it("creates the contact, conversation and message", async () => {
    const res = await processWechatMessage({
      channelAccountId: accountId,
      message: {
        ToUserName: "gh_officialaccount",
        FromUserName: openId,
        CreateTime: "1700000000",
        MsgType: "text",
        Content: "你好, where is my order?",
        MsgId: msgId,
      },
    })
    expect(res.processed).toBe(true)

    const contact = await db.contact.findFirst({
      where: { workspace_id: t.workspaceId, custom_fields: { path: "$.wechat_openid", equals: openId } },
    })
    expect(contact).toBeTruthy()
    expect(contact!.source).toBe("wechat")

    const message = await db.message.findFirst({
      where: { provider_message_id: msgId },
      include: { conversation: true },
    })
    expect(message).toBeTruthy()
    expect(message!.channel).toBe("wechat")
    expect(message!.type).toBe("text")
    expect(message!.body).toBe("你好, where is my order?")
    expect(message!.status).toBe("delivered")
    // WeChat's own CreateTime, not the time we happened to process it.
    expect(message!.sent_at?.toISOString()).toBe("2023-11-14T22:13:20.000Z")
    // The OpenID is the outbound send address.
    expect(message!.conversation.external_thread_id).toBe(openId)
    expect(message!.conversation.channel_account_id).toBe(accountId)
    expect(message!.conversation.unread_count).toBe(1)
    expect(message!.conversation.assigned_to).toBe("bot")
  })

  it("dedupes a redelivery of the same MsgId", async () => {
    const res = await processWechatMessage({
      channelAccountId: accountId,
      message: {
        FromUserName: openId,
        CreateTime: "1700000000",
        MsgType: "text",
        Content: "你好, where is my order?",
        MsgId: msgId,
      },
    })
    expect(res.processed).toBe(false)
    expect(await db.message.count({ where: { provider_message_id: msgId } })).toBe(1)
  })

  it("reuses the same conversation for the next message from that OpenID", async () => {
    const second = `wechat-${Date.now()}-2`
    await processWechatMessage({
      channelAccountId: accountId,
      message: { FromUserName: openId, MsgType: "text", Content: "still waiting", MsgId: second },
    })
    const conversations = await db.conversation.count({
      where: { workspace_id: t.workspaceId, channel_account_id: accountId },
    })
    expect(conversations).toBe(1)
  })
})

describe("events", () => {
  it("records an unsubscribe without bumping the unread badge", async () => {
    const before = await db.conversation.findFirst({
      where: { workspace_id: t.workspaceId, channel_account_id: accountId },
    })
    await processWechatMessage({
      channelAccountId: accountId,
      message: {
        FromUserName: openId,
        MsgType: "event",
        Event: "unsubscribe",
        CreateTime: String(Math.floor(Date.now() / 1000)),
      },
    })
    const after = await db.conversation.findFirst({ where: { id: before!.id } })
    expect(after!.unread_count).toBe(before!.unread_count)

    const event = await db.message.findFirst({
      where: { conversation_id: before!.id },
      orderBy: { id: "desc" },
    })
    expect(event!.body).toBe("[unsubscribed]")
    expect(event!.type).toBe("text")
  })

  it("dedupes an event redelivery, which carries no MsgId", async () => {
    const createTime = String(Math.floor(Date.now() / 1000) + 5)
    const message = {
      FromUserName: openId,
      MsgType: "event",
      Event: "subscribe",
      CreateTime: createTime,
    }
    expect((await processWechatMessage({ channelAccountId: accountId, message })).processed).toBe(true)
    expect((await processWechatMessage({ channelAccountId: accountId, message })).processed).toBe(false)
  })
})

describe("callback route", () => {
  it("answers the console's URL verification and activates the account", async () => {
    const timestamp = String(Math.floor(Date.now() / 1000))
    const nonce = "nonce-verify"
    const signature = wechatSignature([verifyToken, timestamp, nonce])
    const res = await GET(
      new Request(
        `http://127.0.0.1:3000/api/webhooks/wechat/${webhookToken}?signature=${signature}&timestamp=${timestamp}&nonce=${nonce}&echostr=echo-me`
      ),
      ctx(webhookToken)
    )
    expect(res.status).toBe(200)
    expect(await res.text()).toBe("echo-me")

    const account = await db.channelAccount.findUnique({ where: { id: accountId } })
    expect(account!.status).toBe("active")
    expect((account!.meta_json as Record<string, unknown>).verified_at).toBeTruthy()
  })

  it("rejects a verification signed with the wrong token", async () => {
    const timestamp = String(Math.floor(Date.now() / 1000))
    const nonce = "nonce-bad"
    const signature = wechatSignature(["not-the-token", timestamp, nonce])
    const res = await GET(
      new Request(
        `http://127.0.0.1:3000/api/webhooks/wechat/${webhookToken}?signature=${signature}&timestamp=${timestamp}&nonce=${nonce}&echostr=echo-me`
      ),
      ctx(webhookToken)
    )
    expect(res.status).toBe(403)
  })

  it("rejects a delivery whose routing token matches no account", async () => {
    const res = await POST(signedPost(xml({ FromUserName: openId, MsgType: "text", Content: "hi" }), "nope"), ctx("nope"))
    expect(res.status).toBe(403)
  })

  it("rejects a forged signature", async () => {
    const body = xml({ FromUserName: openId, MsgType: "text", Content: "hi", MsgId: "forged-1" })
    const res = await POST(signedPost(body, webhookToken, "wrong-token"), ctx(webhookToken))
    expect(res.status).toBe(401)
    expect(await db.message.count({ where: { provider_message_id: "forged-1" } })).toBe(0)
  })

  it("acks a signed delivery inside WeChat's 5-second budget", async () => {
    const msgId = `wechat-route-${Date.now()}`
    const body = xml({
      ToUserName: "gh_officialaccount",
      FromUserName: openId,
      CreateTime: "1700000001",
      MsgType: "text",
      Content: "routed",
      MsgId: msgId,
    })

    const started = Date.now()
    const res = await POST(signedPost(body), ctx(webhookToken))
    const elapsed = Date.now() - started

    expect(res.status).toBe(200)
    // `success` is WeChat's "received, nothing to say" body.
    expect(await res.text()).toBe("success")
    // WeChat shows the user an error past 5s, so the route must not process.
    expect(elapsed).toBeLessThan(5_000)

    // The message itself is handled on the `inbound` queue (no worker runs in
    // this process), so what is asserted here is the ack; `processWechatMessage`
    // is covered directly by the cases above.
  })
})

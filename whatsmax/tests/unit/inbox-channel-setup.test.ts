import { describe, it, expect } from "vitest"
import { encrypt } from "@/lib/crypto"
import {
  encryptWebhookToken,
  readWebhookToken,
  whatsappGlobalWebhookUrl,
  whatsappWebhookUrl,
} from "@/modules/whatsapp/services/embedded-signup"
import { metaObjectFor, metaWebhookUrl } from "@/modules/inbox/services/meta-subscription"
import { env } from "@/lib/env"

/**
 * Channel Setup helpers: the per-WABA verify token is stored encrypted (Laravel's
 * `encrypted` cast) and the displayed webhook URLs must match the routes Meta
 * will actually call.
 */

const base = env.appUrl.replace(/\/+$/, "")

describe("webhook verify token at rest", () => {
  it("round-trips a token through encryptWebhookToken / readWebhookToken", () => {
    const token = "a".repeat(48)
    const stored = encryptWebhookToken(token)
    expect(stored).not.toBe(token)
    expect(stored).not.toContain(token)
    expect(readWebhookToken(stored)).toBe(token)
  })

  it("produces a different ciphertext each time (random IV), so the unique column never collides", () => {
    expect(encryptWebhookToken("same-token")).not.toBe(encryptWebhookToken("same-token"))
  })

  it("returns a plaintext legacy token as-is", () => {
    expect(readWebhookToken("plain-legacy-token-123")).toBe("plain-legacy-token-123")
    expect(readWebhookToken("dGhpcyBpcyBiYXNlNjQ=")).toBe("dGhpcyBpcyBiYXNlNjQ=")
  })

  it("reads a value encrypted with the generic helper too", () => {
    expect(readWebhookToken(encrypt("xyz"))).toBe("xyz")
  })

  it("returns null for a Laravel encrypted-cast payload it cannot decrypt", () => {
    const laravel = Buffer.from(
      JSON.stringify({ iv: "aXY=", value: "Y2lwaGVy", mac: "abc", tag: "" })
    ).toString("base64")
    expect(readWebhookToken(laravel)).toBeNull()
  })

  it("returns null for empty input", () => {
    expect(readWebhookToken(null)).toBeNull()
    expect(readWebhookToken(undefined)).toBeNull()
    expect(readWebhookToken("")).toBeNull()
  })
})

describe("webhook URLs", () => {
  it("builds the per-WABA WhatsApp callback with the token as the last segment", () => {
    expect(whatsappWebhookUrl("tok123")).toBe(`${base}/api/webhooks/whatsapp/tok123`)
  })

  it("builds the shared global WhatsApp callback", () => {
    expect(whatsappGlobalWebhookUrl()).toBe(`${base}/api/webhooks/whatsapp/global`)
  })

  it("builds the Meta (Instagram / Messenger) callback WITH the verify-token segment", () => {
    // /api/webhooks/meta alone 404s — the route is /api/webhooks/meta/[token].
    expect(metaWebhookUrl("verify-me")).toBe(`${base}/api/webhooks/meta/verify-me`)
  })

  it("maps channels to Meta webhook objects", () => {
    expect(metaObjectFor("instagram")).toBe("instagram")
    expect(metaObjectFor("messenger")).toBe("page")
  })
})

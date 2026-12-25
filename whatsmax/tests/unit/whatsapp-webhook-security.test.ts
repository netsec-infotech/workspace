import { describe, it, expect } from "vitest"
import crypto from "node:crypto"
import {
  verifyMetaHmac,
  appAccessToken,
  globalVerifyToken,
  hashWebhookToken,
} from "@/modules/whatsapp/services/webhook-security"
import { sha256 } from "@/lib/crypto"

/**
 * The WhatsApp webhook is a public, unauthenticated endpoint — the HMAC check
 * is the only thing stopping anyone from injecting inbound messages into a
 * tenant's inbox.
 */

const SECRET = "meta-app-secret-abc123"
const sign = (body: string, secret = SECRET) =>
  "sha256=" + crypto.createHmac("sha256", secret).update(body, "utf8").digest("hex")

describe("whatsapp/verifyMetaHmac", () => {
  const body = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "1" }] })

  it("accepts a correctly signed body", () => {
    expect(verifyMetaHmac(body, sign(body), SECRET)).toBe(true)
  })

  it("rejects a missing signature header", () => {
    expect(verifyMetaHmac(body, null, SECRET)).toBe(false)
    expect(verifyMetaHmac(body, "", SECRET)).toBe(false)
  })

  it("rejects a signature produced with a different secret", () => {
    expect(verifyMetaHmac(body, sign(body, "someone-elses-secret"), SECRET)).toBe(false)
  })

  it("rejects when the body was modified after signing", () => {
    const signature = sign(body)
    const tampered = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "2" }] })
    expect(verifyMetaHmac(tampered, signature, SECRET)).toBe(false)
  })

  it("rejects a signature missing the sha256= prefix", () => {
    const hex = crypto.createHmac("sha256", SECRET).update(body, "utf8").digest("hex")
    expect(verifyMetaHmac(body, hex, SECRET)).toBe(false)
  })

  it("rejects a truncated or padded signature without throwing", () => {
    const good = sign(body)
    expect(verifyMetaHmac(body, good.slice(0, -2), SECRET)).toBe(false)
    expect(verifyMetaHmac(body, good + "00", SECRET)).toBe(false)
  })

  it("is byte-exact: whitespace differences in the body invalidate it", () => {
    const signature = sign(body)
    expect(verifyMetaHmac(body + " ", signature, SECRET)).toBe(false)
  })

  it("handles a body containing multi-byte UTF-8 correctly", () => {
    const unicode = JSON.stringify({ text: "مرحبا 👋 你好" })
    expect(verifyMetaHmac(unicode, sign(unicode), SECRET)).toBe(true)
  })

  it("handles an empty body", () => {
    expect(verifyMetaHmac("", sign(""), SECRET)).toBe(true)
    expect(verifyMetaHmac("", sign("x"), SECRET)).toBe(false)
  })
})

describe("whatsapp credential helpers", () => {
  it("builds the app access token in Meta's appId|appSecret form", () => {
    expect(appAccessToken("123", "abc")).toBe("123|abc")
  })

  it("derives a stable global verify token from the app credentials", () => {
    const a = globalVerifyToken("123", "abc")
    expect(a).toBe(globalVerifyToken("123", "abc"))
    expect(a).toBe(sha256("123abcwh_global_verify"))
    expect(a).not.toBe(globalVerifyToken("123", "abd"))
    expect(a).toMatch(/^[0-9a-f]{64}$/)
  })

  it("hashes per-WABA webhook tokens with sha256 for O(1) lookup", () => {
    expect(hashWebhookToken("tok_abc")).toBe(sha256("tok_abc"))
    expect(hashWebhookToken("tok_abc")).not.toBe(hashWebhookToken("tok_abd"))
  })
})

import { describe, it, expect } from "vitest"
import crypto from "crypto"
import {
  aesKeyBuffer,
  decryptMessage,
  encryptMessage,
  parseWechatXml,
  verifySignature,
  wechatSignature,
  WechatCryptoError,
} from "@/modules/wechat/services/wechat-crypto"
import { chunkWechatText } from "@/modules/inbox/services/channel-driver"
import { wechatEventId } from "@/modules/wechat/services/wechat-inbound"

/**
 * WeChat is the only channel whose callbacks we authenticate and decrypt
 * ourselves, so this is the file that stops a forged or malformed delivery from
 * reaching the inbox. The AES key below is a throwaway: WeChat's EncodingAESKey
 * is 43 characters of base64 alphabet, and `aesKeyBuffer` appends the padding.
 */

const AES_KEY = "a".repeat(43)
const APP_ID = "wx1234567890abcdef"
const TOKEN = "abc123token"

function xml(fields: Record<string, string>): string {
  const body = Object.entries(fields)
    .map(([k, v]) => `<${k}><![CDATA[${v}]]></${k}>`)
    .join("")
  return `<xml>${body}</xml>`
}

describe("wechatSignature", () => {
  it("is SHA-1 over the sorted parts, order-independent", () => {
    const parts = [TOKEN, "1700000000", "nonce42"]
    const expected = crypto
      .createHash("sha1")
      .update([...parts].sort().join(""))
      .digest("hex")
    expect(wechatSignature(parts)).toBe(expected)
    expect(wechatSignature([...parts].reverse())).toBe(expected)
  })
})

describe("verifySignature", () => {
  const timestamp = "1700000000"
  const nonce = "nonce42"

  it("accepts a plain-mode signature over token + timestamp + nonce", () => {
    const signature = wechatSignature([TOKEN, timestamp, nonce])
    expect(verifySignature({ token: TOKEN, timestamp, nonce, signature })).toBe(true)
  })

  it("accepts a safe-mode signature that also covers the ciphertext", () => {
    const encrypt = "Y2lwaGVydGV4dA=="
    const signature = wechatSignature([TOKEN, timestamp, nonce, encrypt])
    expect(verifySignature({ token: TOKEN, timestamp, nonce, signature, encrypt })).toBe(true)
  })

  it("rejects a safe-mode signature that omits the ciphertext", () => {
    // Someone replaying the <Encrypt> body of another delivery under a signature
    // they captured from a plain-mode one.
    const encrypt = "Y2lwaGVydGV4dA=="
    const signature = wechatSignature([TOKEN, timestamp, nonce])
    expect(verifySignature({ token: TOKEN, timestamp, nonce, signature, encrypt })).toBe(false)
  })

  it("rejects the wrong token, a tampered timestamp and a missing signature", () => {
    const signature = wechatSignature([TOKEN, timestamp, nonce])
    expect(verifySignature({ token: "other", timestamp, nonce, signature })).toBe(false)
    expect(verifySignature({ token: TOKEN, timestamp: "1700000001", nonce, signature })).toBe(false)
    expect(verifySignature({ token: TOKEN, timestamp, nonce, signature: "" })).toBe(false)
    expect(verifySignature({ token: "", timestamp, nonce, signature })).toBe(false)
  })
})

describe("aesKeyBuffer", () => {
  it("expands the 43-character EncodingAESKey to 32 bytes", () => {
    expect(aesKeyBuffer(AES_KEY)).toHaveLength(32)
  })

  it("refuses a key of the wrong length", () => {
    expect(() => aesKeyBuffer("tooshort")).toThrow(WechatCryptoError)
  })
})

describe("decryptMessage", () => {
  it("round-trips a message through WeChat's framing", () => {
    const original = xml({ FromUserName: "oUser123", MsgType: "text", Content: "hello 你好" })
    const encrypted = encryptMessage(original, AES_KEY, APP_ID)
    expect(decryptMessage(encrypted, AES_KEY, APP_ID)).toBe(original)
  })

  it("survives a payload whose length lands exactly on the 32-byte block", () => {
    // The padding branch WeChat's 32-byte PKCS#7 needs and Node's 16-byte
    // auto-unpad would get wrong.
    for (const size of [1, 11, 12, 13, 32, 33, 64]) {
      const original = `<xml><Content><![CDATA[${"x".repeat(size)}]]></Content></xml>`
      const encrypted = encryptMessage(original, AES_KEY, APP_ID)
      expect(decryptMessage(encrypted, AES_KEY, APP_ID), `size ${size}`).toBe(original)
    }
  })

  it("rejects a message encrypted for another Official Account", () => {
    const encrypted = encryptMessage(xml({ Content: "hi" }), AES_KEY, "wxSOMEONEELSE")
    expect(() => decryptMessage(encrypted, AES_KEY, APP_ID)).toThrow(WechatCryptoError)
  })

  it("rejects ciphertext that does not decrypt under this key", () => {
    const encrypted = encryptMessage(xml({ Content: "hi" }), AES_KEY, APP_ID)
    expect(() => decryptMessage(encrypted, "b".repeat(43), APP_ID)).toThrow(WechatCryptoError)
  })

  it("rejects a payload that declares an impossible message length", () => {
    // random(16) | len(4) | … with a length far past the buffer.
    const key = aesKeyBuffer(AES_KEY)
    const body = Buffer.concat([crypto.randomBytes(16), Buffer.alloc(4, 0xff), Buffer.alloc(8)])
    const padLen = 32 - (body.length % 32)
    const cipher = crypto.createCipheriv("aes-256-cbc", key, key.subarray(0, 16))
    cipher.setAutoPadding(false)
    const forged = Buffer.concat([
      cipher.update(Buffer.concat([body, Buffer.alloc(padLen, padLen)])),
      cipher.final(),
    ]).toString("base64")

    expect(() => decryptMessage(forged, AES_KEY, APP_ID)).toThrow(WechatCryptoError)
  })
})

describe("parseWechatXml", () => {
  it("flattens CDATA and plain fields", () => {
    const parsed = parseWechatXml(
      "<xml><ToUserName><![CDATA[gh_abc]]></ToUserName><FromUserName><![CDATA[oUser]]></FromUserName>" +
        "<CreateTime>1700000000</CreateTime><MsgType><![CDATA[text]]></MsgType>" +
        "<Content><![CDATA[hi]]></Content><MsgId>2400000001</MsgId></xml>"
    )
    expect(parsed).toMatchObject({
      ToUserName: "gh_abc",
      FromUserName: "oUser",
      CreateTime: "1700000000",
      MsgType: "text",
      Content: "hi",
      MsgId: "2400000001",
    })
  })

  it("keeps a nested block as raw inner XML rather than losing the message", () => {
    const parsed = parseWechatXml(
      "<xml><MsgType><![CDATA[event]]></MsgType><ScanCodeInfo><ScanType><![CDATA[qrcode]]></ScanType></ScanCodeInfo></xml>"
    )
    expect(parsed.MsgType).toBe("event")
    expect(parsed.ScanCodeInfo).toContain("qrcode")
  })

  it("returns an empty map for a body that is not WeChat XML", () => {
    expect(parseWechatXml("not xml at all")).toEqual({})
  })
})

describe("wechatEventId", () => {
  it("dedupes ordinary messages on MsgId", () => {
    expect(wechatEventId({ MsgId: "2400000001", FromUserName: "oUser" })).toBe("msg:2400000001")
  })

  it("dedupes events, which carry no MsgId, on sender + event + time", () => {
    const first = wechatEventId({
      FromUserName: "oUser",
      MsgType: "event",
      Event: "subscribe",
      CreateTime: "1700000000",
    })
    const redelivery = wechatEventId({
      FromUserName: "oUser",
      MsgType: "event",
      Event: "subscribe",
      CreateTime: "1700000000",
    })
    const later = wechatEventId({
      FromUserName: "oUser",
      MsgType: "event",
      Event: "subscribe",
      CreateTime: "1700000001",
    })
    expect(first).toBe(redelivery)
    expect(first).not.toBe(later)
  })
})

describe("chunkWechatText", () => {
  it("leaves a short message alone", () => {
    expect(chunkWechatText("hello")).toEqual(["hello"])
  })

  it("keeps every chunk inside the byte budget", () => {
    const long = "a".repeat(5000)
    const chunks = chunkWechatText(long, 1800)
    expect(chunks.length).toBeGreaterThan(2)
    for (const chunk of chunks) expect(Buffer.byteLength(chunk, "utf8")).toBeLessThanOrEqual(1800)
    expect(chunks.join("")).toBe(long)
  })

  it("counts bytes, not characters, for multi-byte text", () => {
    // Each of these is 3 UTF-8 bytes, so 100 of them exceed a 100-byte budget.
    const chunks = chunkWechatText("好".repeat(100), 100)
    expect(chunks.length).toBe(4)
    for (const chunk of chunks) expect(Buffer.byteLength(chunk, "utf8")).toBeLessThanOrEqual(100)
  })

  it("never splits a multi-byte character across chunks", () => {
    const chunks = chunkWechatText("你好世界".repeat(50), 101)
    for (const chunk of chunks) {
      expect(chunk.includes("�")).toBe(false)
      expect(Buffer.from(chunk, "utf8").toString("utf8")).toBe(chunk)
    }
  })

  it("prefers a line break near the end of a chunk", () => {
    const text = `${"a".repeat(90)}\n${"b".repeat(90)}`
    const chunks = chunkWechatText(text, 100)
    expect(chunks[0]).toBe("a".repeat(90))
    expect(chunks[1]).toBe("b".repeat(90))
  })
})

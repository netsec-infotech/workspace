import { describe, it, expect, vi } from "vitest"
import {
  encrypt,
  decrypt,
  encryptJson,
  decryptJson,
  sha256,
  randomToken,
  timingSafeEqual,
} from "@/lib/crypto"

/**
 * Credentials at rest depend entirely on these primitives — a silent change
 * here would either leak secrets or make every stored integration undecryptable.
 */
describe("lib/crypto", () => {
  it("round-trips a plaintext through AES-256-GCM", () => {
    const secret = "sk_live_51H8xYzABCDEF"
    expect(decrypt(encrypt(secret))).toBe(secret)
  })

  it("round-trips unicode and empty strings", () => {
    for (const value of ["", "🔐 حساب مستخدم", "line1\nline2\ttab"]) {
      expect(decrypt(encrypt(value))).toBe(value)
    }
  })

  it("produces a different ciphertext each time (random IV)", () => {
    const a = encrypt("same-input")
    const b = encrypt("same-input")
    expect(a).not.toBe(b)
    expect(decrypt(a)).toBe(decrypt(b))
  })

  it("emits base64 of iv(12) + tag(16) + ciphertext", () => {
    const buf = Buffer.from(encrypt("x"), "base64")
    expect(buf.length).toBe(12 + 16 + 1)
  })

  it("rejects a tampered ciphertext instead of returning garbage", () => {
    const payload = Buffer.from(encrypt("sensitive"), "base64")
    payload[payload.length - 1] ^= 0xff
    expect(() => decrypt(payload.toString("base64"))).toThrow()
  })

  it("rejects a tampered auth tag", () => {
    const payload = Buffer.from(encrypt("sensitive"), "base64")
    payload[13] ^= 0xff
    expect(() => decrypt(payload.toString("base64"))).toThrow()
  })

  it("round-trips JSON credential maps", () => {
    const creds = { key: "abc", secret: "def", nested: { enabled: true, count: 3 } }
    expect(decryptJson(encryptJson(creds))).toEqual(creds)
  })

  it("decryptJson returns null for empty or corrupt input rather than throwing", () => {
    expect(decryptJson(null)).toBeNull()
    expect(decryptJson(undefined)).toBeNull()
    expect(decryptJson("")).toBeNull()
    expect(decryptJson("not-base64-ciphertext")).toBeNull()
  })

  it("sha256 is stable and matches the known digest", () => {
    expect(sha256("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    )
    expect(sha256("abc")).toBe(sha256("abc"))
    expect(sha256("abc")).not.toBe(sha256("abd"))
  })

  it("randomToken is url-safe and unique", () => {
    const tokens = new Set(Array.from({ length: 200 }, () => randomToken(24)))
    expect(tokens.size).toBe(200)
    for (const t of tokens) expect(t).toMatch(/^[A-Za-z0-9_-]+$/)
  })

  it("timingSafeEqual compares by value and tolerates length mismatch", () => {
    expect(timingSafeEqual("abc", "abc")).toBe(true)
    expect(timingSafeEqual("abc", "abd")).toBe(false)
    expect(timingSafeEqual("abc", "abcd")).toBe(false)
    expect(timingSafeEqual("", "")).toBe(true)
  })

  // A production install that forgot APP_ENCRYPTION_KEY must fail loudly rather
  // than encrypting every buyer's provider credentials under a key derived from
  // a constant that ships in the source.
  it("refuses to derive a key in production when APP_ENCRYPTION_KEY is missing or malformed", () => {
    const realKey = process.env.APP_ENCRYPTION_KEY
    try {
      vi.stubEnv("NODE_ENV", "production")

      delete process.env.APP_ENCRYPTION_KEY
      expect(() => encrypt("secret")).toThrow(/APP_ENCRYPTION_KEY is not set/)

      process.env.APP_ENCRYPTION_KEY = "not-hex"
      expect(() => encrypt("secret")).toThrow(/not a valid 32-byte hex key/)

      process.env.APP_ENCRYPTION_KEY = "a".repeat(64)
      expect(() => encrypt("secret")).not.toThrow()
    } finally {
      vi.unstubAllEnvs()
      if (realKey === undefined) delete process.env.APP_ENCRYPTION_KEY
      else process.env.APP_ENCRYPTION_KEY = realKey
    }
  })
})

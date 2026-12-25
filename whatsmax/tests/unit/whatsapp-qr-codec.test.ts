import { describe, it, expect } from "vitest"
import { encryptJson, decryptJson } from "@/lib/crypto"

/**
 * The trap this file exists to prevent.
 *
 * Baileys credentials and Signal keys are full of Buffers. `encryptJson` uses a
 * bare `JSON.stringify`, which writes a Buffer as {"type":"Buffer","data":[…]}
 * and hands that plain object back on read. Nothing throws — the session saves,
 * reloads, and then fails to decrypt a single message, with no error anywhere
 * near the actual corruption.
 *
 * `baileys` is an opt-in dependency (`npm run gateway:install`) because it pulls
 * a GPL-3.0 transitive dependency that has no place in a default install, and
 * `@/gateway/codec` imports it for `BufferJSON`. So both are loaded dynamically
 * and the whole suite skips when the gateway was not installed.
 */
type Creds = {
  noiseKey: { private: Buffer }
  signedIdentityKey: { private: Buffer; public: Buffer }
  signedPreKey: { keyPair: { private: Buffer }; signature: Buffer }
  registrationId: number
}

type EncodeAuth = <T>(value: T) => string
type DecodeAuth = <T>(value: string | null) => T | null

let initAuthCreds: (() => Creds) | null = null
let encodeAuth: EncodeAuth | null = null
let decodeAuth: DecodeAuth | null = null
try {
  initAuthCreds = (await import("baileys")).initAuthCreds as unknown as () => Creds
  const codec = await import("@/gateway/codec")
  encodeAuth = codec.encodeAuth as unknown as EncodeAuth
  decodeAuth = codec.decodeAuth as unknown as DecodeAuth
} catch {
  // baileys absent — the gateway was not installed on this machine.
}

const suite = initAuthCreds && encodeAuth && decodeAuth ? describe : describe.skip

suite("Baileys auth codec", () => {
  it("round-trips Buffers, which the generic JSON codec does not", () => {
    const creds = initAuthCreds!()
    expect(Buffer.isBuffer(creds.noiseKey.private)).toBe(true)

    // What we must NOT use.
    const viaJson = decryptJson<Creds>(encryptJson(creds))!
    expect(Buffer.isBuffer(viaJson.noiseKey.private)).toBe(false)

    // What we do use.
    const restored = decodeAuth!<Creds>(encodeAuth!(creds))!
    expect(Buffer.isBuffer(restored.noiseKey.private)).toBe(true)
    expect(Buffer.compare(restored.noiseKey.private, creds.noiseKey.private)).toBe(0)
  })

  it("preserves every Buffer-bearing field of a real credential set", () => {
    const creds = initAuthCreds!()
    const restored = decodeAuth!<Creds>(encodeAuth!(creds))!

    expect(Buffer.compare(restored.signedIdentityKey.private, creds.signedIdentityKey.private)).toBe(0)
    expect(Buffer.compare(restored.signedIdentityKey.public, creds.signedIdentityKey.public)).toBe(0)
    expect(Buffer.compare(restored.signedPreKey.keyPair.private, creds.signedPreKey.keyPair.private)).toBe(0)
    expect(Buffer.compare(restored.signedPreKey.signature, creds.signedPreKey.signature)).toBe(0)
    expect(restored.registrationId).toBe(creds.registrationId)
  })

  it("survives a nested Uint8Array the way a Signal key store stores one", () => {
    const value = { keyData: new Uint8Array([1, 2, 3, 250]), nested: { blob: Buffer.from("hi") } }
    const restored = decodeAuth!<{ keyData: Buffer; nested: { blob: Buffer } }>(encodeAuth!(value))!

    expect(Buffer.isBuffer(restored.keyData)).toBe(true)
    expect([...restored.keyData]).toEqual([1, 2, 3, 250])
    expect(restored.nested.blob.toString("utf8")).toBe("hi")
  })

  it("returns null rather than throwing on unusable input", () => {
    expect(decodeAuth!(null)).toBeNull()
    expect(decodeAuth!("")).toBeNull()
    expect(decodeAuth!("not-encrypted")).toBeNull()
  })

  it("encrypts at rest — the stored string is not readable plaintext", () => {
    const encoded = encodeAuth!({ secret: "hunter2" })
    expect(encoded).not.toContain("hunter2")
  })
})

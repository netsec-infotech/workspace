/**
 * Encoding for Baileys auth state.
 *
 * ⚠️ Do NOT replace this with `encryptJson` / `decryptJson` from @/lib/crypto.
 *
 * Those use a bare `JSON.stringify`, which serializes a Buffer as
 * `{"type":"Buffer","data":[...]}` and hands that plain object back on read.
 * Baileys' credentials and Signal keys are full of Buffers and Uint8Arrays, so
 * the session appears to save correctly and then fails to decrypt a single
 * message — with no error at the point of corruption. Verified empirically:
 * `Buffer.isBuffer(decryptJson(encryptJson(creds)).noiseKey.private)` is false.
 *
 * `BufferJSON` is Baileys' own replacer/reviver pair and round-trips Buffers
 * byte-for-byte. `tests/unit/whatsapp-qr-codec.test.ts` pins this.
 *
 * This file lives under src/gateway (not src/modules/whatsapp-qr) precisely
 * because it imports `baileys`, which must never reach the Next bundle.
 */

import { BufferJSON } from "baileys"
import { encrypt, decrypt } from "@/lib/crypto"

/** Serialize Buffer-bearing auth state, then encrypt at rest. */
export function encodeAuth(value: unknown): string {
  return encrypt(JSON.stringify(value, BufferJSON.replacer))
}

/** Inverse of `encodeAuth`. Returns null on empty or undecryptable input. */
export function decodeAuth<T>(payload: string | null | undefined): T | null {
  if (!payload) return null
  try {
    return JSON.parse(decrypt(payload), BufferJSON.reviver) as T
  } catch {
    return null
  }
}

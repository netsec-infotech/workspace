import crypto from "crypto"

/**
 * AES-256-GCM encryption for sensitive stored values (provider credentials,
 * webhook tokens, etc.) — the Next.js equivalent of Laravel's `encrypted` casts.
 *
 * Key: APP_ENCRYPTION_KEY (64 hex chars = 32 bytes).
 * Output format: base64( iv(12) | authTag(16) | ciphertext )
 */

const ALGO = "aes-256-gcm"
const IV_LEN = 12
const TAG_LEN = 16

const KEY_HELP =
  "Set APP_ENCRYPTION_KEY to 64 hex characters (generate one with `openssl rand -hex 32`) " +
  "and restart the app, worker and scheduler."

let warnedAboutDevKey = false

function getKey(): Buffer {
  const raw = process.env.APP_ENCRYPTION_KEY || ""
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, "hex")

  // Outside development a missing or malformed key is fatal. Deriving one from a
  // constant would encrypt every install's provider credentials (Meta tokens,
  // gateway secrets, SMTP passwords, AI keys) under a key that ships in the
  // source, so anyone with the code could read them straight out of the database.
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      raw
        ? `APP_ENCRYPTION_KEY is not a valid 32-byte hex key. ${KEY_HELP}`
        : `APP_ENCRYPTION_KEY is not set. ${KEY_HELP}`
    )
  }

  // Development and tests only: a deterministic key so a local checkout runs
  // before the operator has generated a real one.
  if (!warnedAboutDevKey) {
    warnedAboutDevKey = true
    console.warn(`[crypto] APP_ENCRYPTION_KEY missing or invalid — using an insecure development key. ${KEY_HELP}`)
  }
  return crypto.createHash("sha256").update(raw || "insecure-dev-key").digest()
}

export function encrypt(plaintext: string): string {
  const iv = crypto.randomBytes(IV_LEN)
  const cipher = crypto.createCipheriv(ALGO, getKey(), iv)
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([iv, tag, enc]).toString("base64")
}

export function decrypt(payload: string): string {
  const buf = Buffer.from(payload, "base64")
  const iv = buf.subarray(0, IV_LEN)
  const tag = buf.subarray(IV_LEN, IV_LEN + TAG_LEN)
  const enc = buf.subarray(IV_LEN + TAG_LEN)
  const decipher = crypto.createDecipheriv(ALGO, getKey(), iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8")
}

/** Encrypt a JSON-serializable object (e.g. a credentials map). */
export function encryptJson(value: unknown): string {
  return encrypt(JSON.stringify(value ?? null))
}

/** Decrypt to a JSON value; returns null on empty/invalid input. */
export function decryptJson<T = Record<string, unknown>>(
  payload: string | null | undefined
): T | null {
  if (!payload) return null
  try {
    return JSON.parse(decrypt(payload)) as T
  } catch {
    return null
  }
}

/** One-way SHA-256 hash (hex) — for lookups like webhook_verify_token_hash. */
export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex")
}

/** URL-safe random token (for invitations, magic links, webhook secrets, etc.). */
export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url")
}

/** Constant-time string comparison. */
export function timingSafeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  if (ab.length !== bb.length) return false
  return crypto.timingSafeEqual(ab, bb)
}

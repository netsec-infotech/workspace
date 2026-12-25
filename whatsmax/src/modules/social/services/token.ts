import { decrypt, decryptJson, encryptJson } from "@/lib/crypto"

/**
 * Social account token (de)serialization helpers.
 *
 * The `access_token` column stores an encrypted JSON envelope of the shape
 * `{ access_token: "<raw>" }` (written by the OAuth callback, manual connect and
 * the publisher's inline refresh). `refresh_token` stores `{ refresh_token }`.
 * These helpers keep read/write consistent across the OAuth callback, the
 * publish drivers and the token-refresh scheduler, while tolerating a legacy
 * plain-encrypted-string form.
 */

export function encodeAccessToken(token: string): string {
  return encryptJson({ access_token: token })
}

export function decodeAccessToken(stored: string | null | undefined): string {
  if (!stored) return ""
  const obj = decryptJson<{ access_token?: string }>(stored)
  if (obj && typeof obj.access_token === "string") return obj.access_token
  // Legacy fallback: value was a plain encrypted string.
  try {
    return decrypt(stored)
  } catch {
    return stored
  }
}

export function encodeRefreshToken(token: string): string {
  return encryptJson({ refresh_token: token })
}

export function decodeRefreshToken(stored: string | null | undefined): string | null {
  if (!stored) return null
  const obj = decryptJson<{ refresh_token?: string }>(stored)
  if (obj && typeof obj.refresh_token === "string") return obj.refresh_token
  try {
    return decrypt(stored)
  } catch {
    return stored
  }
}

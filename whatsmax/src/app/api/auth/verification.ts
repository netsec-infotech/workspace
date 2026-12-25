import crypto from "crypto"
import { timingSafeEqual } from "@/lib/crypto"
import { env } from "@/lib/env"

/**
 * Signed email-verification links — the Next.js equivalent of Laravel's
 * `URL::temporarySignedRoute()` verification URLs.
 *
 * Token format: base64url(`${userId}.${expiresMs}.${hmacHex}`) where the HMAC is
 * over `${userId}.${email}.${expiresMs}` keyed by AUTH_SECRET. The email is baked
 * into the signature (not the token) so the link is invalidated if the address
 * changes before it is used.
 */

const DEFAULT_TTL_MS = 1000 * 60 * 60 * 24 // 24 hours

function secret(): string {
  return env.authSecret || process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "insecure-dev-secret"
}

function sign(userId: number, email: string, expires: number): string {
  return crypto
    .createHmac("sha256", secret())
    .update(`${userId}.${email.toLowerCase()}.${expires}`)
    .digest("hex")
}

export function createVerificationToken(userId: number, email: string, ttlMs = DEFAULT_TTL_MS): string {
  const expires = Date.now() + ttlMs
  const sig = sign(userId, email, expires)
  return Buffer.from(`${userId}.${expires}.${sig}`, "utf8").toString("base64url")
}

export function verificationLink(userId: number, email: string): string {
  const token = createVerificationToken(userId, email)
  return `${env.appUrl}/verify-email?token=${encodeURIComponent(token)}`
}

export interface VerificationResult {
  valid: boolean
  userId?: number
  reason?: "malformed" | "expired" | "signature"
}

/**
 * Validate a token against the user's *current* email. Caller loads the user by
 * the decoded id, then passes the stored email so a changed address fails.
 */
export function verifyToken(token: string, currentEmail: string): VerificationResult {
  let decoded: string
  try {
    decoded = Buffer.from(token, "base64url").toString("utf8")
  } catch {
    return { valid: false, reason: "malformed" }
  }
  const parts = decoded.split(".")
  if (parts.length !== 3) return { valid: false, reason: "malformed" }
  const userId = Number(parts[0])
  const expires = Number(parts[1])
  const sig = parts[2]
  if (!Number.isInteger(userId) || !Number.isFinite(expires)) {
    return { valid: false, reason: "malformed" }
  }
  if (Date.now() > expires) return { valid: false, userId, reason: "expired" }
  const expected = sign(userId, currentEmail, expires)
  if (!timingSafeEqual(sig, expected)) return { valid: false, userId, reason: "signature" }
  return { valid: true, userId }
}

/** Decode just the user id from a token without validating (for lookup). */
export function peekUserId(token: string): number | null {
  try {
    const decoded = Buffer.from(token, "base64url").toString("utf8")
    const id = Number(decoded.split(".")[0])
    return Number.isInteger(id) ? id : null
  } catch {
    return null
  }
}

// ---- "Can we send a verification mail at all?" ------------------------------

let mailConfiguredCache: { value: boolean; at: number } | null = null
const MAIL_CONFIGURED_TTL_MS = 30_000

/**
 * Whether outbound mail is configured — env SMTP or an active admin SMTP row
 * (SmtpConfiguration::isConfigured()). Drives both auto-verification at
 * registration and whether the `verified` gate is enforced. Cached briefly:
 * the gate runs on every authenticated request.
 */
export async function mailConfigured(): Promise<boolean> {
  if (env.mail.transport === "smtp" && env.mail.host) return true
  if (mailConfiguredCache && Date.now() - mailConfiguredCache.at < MAIL_CONFIGURED_TTL_MS) {
    return mailConfiguredCache.value
  }
  let value = false
  try {
    const { prisma } = await import("@/lib/db")
    const row = await prisma.smtpConfiguration.findFirst({
      where: { is_active: true },
      select: { host: true },
    })
    value = Boolean(row?.host)
  } catch {
    value = false
  }
  mailConfiguredCache = { value, at: Date.now() }
  return value
}

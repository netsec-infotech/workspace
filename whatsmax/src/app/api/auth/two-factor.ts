import { verify } from "otplib"
import { prisma } from "@/lib/db"
import { decrypt, decryptJson, encryptJson } from "@/lib/crypto"

/**
 * Verify a 2FA challenge during login (mirrors TwoFactorController::verify).
 *
 * Accepts either a 6-digit TOTP code (checked against the encrypted secret) or a
 * one-time recovery code (checked against the encrypted recovery-code list, and
 * consumed on success). Returns whether the code was valid.
 */
export async function verifyTwoFactorChallenge(
  user: { id: number; two_factor_secret: string | null; two_factor_recovery_codes: string | null },
  code: string
): Promise<boolean> {
  const trimmed = (code || "").trim()
  if (!trimmed) return false

  // TOTP path — 6 digit numeric code.
  if (/^\d{6}$/.test(trimmed)) {
    if (!user.two_factor_secret) return false
    try {
      const secret = decrypt(user.two_factor_secret)
      const result = await verify({ secret, token: trimmed })
      if (result.valid) return true
    } catch {
      /* fall through to recovery-code check */
    }
  }

  // Recovery-code path — consume the matching code.
  const codes = decryptJson<string[]>(user.two_factor_recovery_codes) ?? []
  const normalized = trimmed.toLowerCase()
  const index = codes.findIndex((c) => c.toLowerCase() === normalized)
  if (index === -1) return false

  const remaining = codes.filter((_, i) => i !== index)
  await prisma.user.update({
    where: { id: user.id },
    data: { two_factor_recovery_codes: encryptJson(remaining) },
  })
  return true
}

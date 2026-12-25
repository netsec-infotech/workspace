import { generateSecret, generateURI } from "otplib"
import QRCode from "qrcode"
import { prisma } from "@/lib/db"
import { handler, ok, fail, noContent } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"
import { encrypt, decryptJson } from "@/lib/crypto"
import { requireCurrentPassword } from "./_shared"
import { env } from "@/lib/env"

/**
 * Two-factor authentication setup + teardown (mirrors Auth/TwoFactorController).
 *
 * GET    — status; when 2FA is enabled, the current recovery codes
 *          (TwoFactorController::show re-renders them on the 2FA page).
 * POST   — generate a fresh TOTP secret, store it (encrypted, unconfirmed) and
 *          return the secret + an otpauth QR data URL for the authenticator app.
 *          Refused while 2FA is already enabled — otherwise re-POSTing would
 *          silently clear `two_factor_confirmed_at` and switch 2FA off without
 *          the password that DELETE demands.
 * DELETE — disable 2FA; requires the current password (::disable).
 */

export const GET = handler(async () => {
  const user = await requireUser()
  const enabled = Boolean(user.two_factor_confirmed_at)
  return ok({
    enabled,
    recovery_codes: enabled ? (decryptJson<string[]>(user.two_factor_recovery_codes) ?? []) : [],
  })
})

export const POST = handler(async () => {
  const user = await requireUser()
  guardDemo()

  if (user.two_factor_confirmed_at) {
    return fail("Two-factor authentication is already enabled. Disable it first to set it up again.", 409)
  }

  const secret = generateSecret()
  const otpauth = generateURI({
    issuer: env.appName,
    label: user.email,
    secret,
  })
  const qr = await QRCode.toDataURL(otpauth)

  await prisma.user.update({
    where: { id: user.id },
    data: {
      two_factor_secret: encrypt(secret),
      two_factor_confirmed_at: null,
    },
  })

  return ok({ secret, otpauth, qr })
})

export const DELETE = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  await requireCurrentPassword(req, user.password)

  await prisma.user.update({
    where: { id: user.id },
    data: {
      two_factor_secret: null,
      two_factor_recovery_codes: null,
      two_factor_confirmed_at: null,
    },
  })

  return noContent()
})

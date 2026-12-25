import { z } from "zod"
import { verify } from "otplib"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"
import { decrypt, encryptJson } from "@/lib/crypto"
import { generateRecoveryCodes } from "../_shared"

/**
 * Confirm 2FA setup by verifying a TOTP code against the pending secret. On
 * success, set two_factor_confirmed_at and generate recovery codes.
 */

const schema = z.object({
  code: z.string().trim().min(6).max(8),
})

export const POST = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const { code } = await parseBody(req, schema)

  if (user.two_factor_confirmed_at) {
    return fail("Two-factor authentication is already enabled.", 409)
  }
  if (!user.two_factor_secret) {
    return fail("Two-factor authentication has not been set up.", 422)
  }

  const secret = decrypt(user.two_factor_secret)
  const result = await verify({ secret, token: code })
  if (!result.valid) {
    return fail("The provided code is invalid.", 422, {
      errors: { code: ["The provided code is invalid."] },
    })
  }

  const recoveryCodes = generateRecoveryCodes()

  await prisma.user.update({
    where: { id: user.id },
    data: {
      two_factor_confirmed_at: new Date(),
      two_factor_recovery_codes: encryptJson(recoveryCodes),
    },
  })

  return ok({ confirmed: true, recovery_codes: recoveryCodes })
})

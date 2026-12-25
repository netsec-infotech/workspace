import { prisma } from "@/lib/db"
import { handler, ok, fail } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"
import { encryptJson } from "@/lib/crypto"
import { generateRecoveryCodes, requireCurrentPassword } from "../_shared"

/**
 * Regenerate the two-factor recovery codes — mirrors
 * TwoFactorController::regenerateCodes (password-confirmed). The old codes stop
 * working immediately. Viewing the current codes is GET /api/app/profile/2fa.
 */
export const POST = handler(async (req) => {
  const user = await requireUser()
  guardDemo()

  if (!user.two_factor_confirmed_at) {
    return fail("Two-factor authentication is not enabled.", 422)
  }
  await requireCurrentPassword(req, user.password)

  const recoveryCodes = generateRecoveryCodes()
  await prisma.user.update({
    where: { id: user.id },
    data: { two_factor_recovery_codes: encryptJson(recoveryCodes) },
  })

  return ok({ recovery_codes: recoveryCodes, message: "Recovery codes regenerated." })
})

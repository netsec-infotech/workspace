import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail } from "@/lib/api"
import { verifyToken, peekUserId } from "@/app/api/auth/verification"
import { emitDomainEvent } from "@/lib/bus"
import { LIMITS, throttle } from "@/lib/rate-limit"

/**
 * Mark the user's email address as verified (mirrors VerifyEmailController).
 * The signed token embeds the user id + email; we reload the user to validate
 * against their *current* email so a changed address invalidates the link.
 */

const schema = z.object({ token: z.string().min(1) })

export const POST = handler(async (req) => {
  // routes/auth.php: `throttle:6,1` on verification.verify.
  await throttle(req, "verification-verify", LIMITS.verification.max, LIMITS.verification.windowSec)
  const { token } = await parseBody(req, schema)

  const userId = peekUserId(token)
  if (!userId) return fail("Invalid verification link.", 422)

  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user) return fail("Invalid verification link.", 422)

  if (user.email_verified_at) {
    return ok({ ok: true, already: true, message: "Email already verified." })
  }

  const result = verifyToken(token, user.email)
  if (!result.valid) {
    const msg =
      result.reason === "expired"
        ? "This verification link has expired. Request a new one."
        : "Invalid verification link."
    return fail(msg, 422)
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { email_verified_at: new Date() },
  })

  await emitDomainEvent("user.email_verified", { userId: user.id, email: user.email })

  return ok({ ok: true, message: "Your email address has been verified." })
})

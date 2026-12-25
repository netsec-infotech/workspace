import { handler, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"
import { LIMITS, throttle } from "@/lib/rate-limit"
import { sendTemplatedMail } from "@/lib/mail-templates"
import { env } from "@/lib/env"
import { verificationLink } from "@/app/api/auth/verification"

/**
 * Resend the email-verification link to the authenticated user
 * (mirrors EmailVerificationNotificationController). No-ops (still 200) if the
 * address is already verified, matching Laravel's "already verified" redirect.
 */

export const POST = handler(async (req) => {
  // The caller is by definition unverified — this route sits outside the gate.
  const user = await requireUser({ allowUnverified: true })
  guardDemo()
  // routes/auth.php: `throttle:6,1` on verification.send.
  await throttle(req, "verification-send", LIMITS.verification.max, LIMITS.verification.windowSec, user.id)

  if (user.email_verified_at) {
    return ok({ ok: true, already: true, message: "Your email is already verified." })
  }

  const link = verificationLink(user.id, user.email)
  await sendTemplatedMail(
    "email_verification",
    user.email,
    { verification_url: link, user_name: user.name },
    {
      subject: `Verify your ${env.appName} email address`,
      html: `<p>Confirm your email address to finish setting up your ${env.appName} account.</p><p><a href="${link}">Verify email address</a></p><p>If you did not create an account, no further action is required.</p>`,
    }
  )

  return ok({ ok: true, message: "A fresh verification link has been sent." })
})

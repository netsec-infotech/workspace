import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok } from "@/lib/api"
import { randomToken, sha256 } from "@/lib/crypto"
import { LIMITS, throttle } from "@/lib/rate-limit"
import { sendTemplatedMail } from "@/lib/mail-templates"
import { env } from "@/lib/env"

const schema = z.object({ email: z.string().email() })

export const POST = handler(async (req) => {
  // routes/auth.php: `throttle:5,1` on password.email.
  await throttle(req, "forgot-password", LIMITS.passwordReset.max, LIMITS.passwordReset.windowSec)
  const { email } = await parseBody(req, schema)
  const normalized = email.toLowerCase().trim()
  const user = await prisma.user.findUnique({ where: { email: normalized } })

  // Always return success to avoid account enumeration.
  if (user) {
    // Only the hash is stored (Laravel's DatabaseTokenRepository hashes too), so
    // a database leak does not hand out working reset links.
    const token = randomToken(32)
    const hashed = sha256(token)
    await prisma.passwordResetToken.upsert({
      where: { email: normalized },
      create: { email: normalized, token: hashed },
      update: { token: hashed, created_at: new Date() },
    })
    const link = `${env.appUrl}/reset-password?token=${token}&email=${encodeURIComponent(normalized)}`
    // Body comes from the admin-editable `reset_password` template; the fallback
    // keeps password resets working if that row is missing or disabled.
    await sendTemplatedMail(
      "reset_password",
      normalized,
      { reset_url: link },
      {
        subject: `Reset your ${env.appName} password`,
        html: `<p>Click <a href="${link}">here</a> to reset your password. This link expires in 60 minutes.</p>`,
      }
    )
  }

  return ok({ ok: true })
})

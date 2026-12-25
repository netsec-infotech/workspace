import bcrypt from "bcryptjs"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail } from "@/lib/api"
import { randomToken, sha256, timingSafeEqual } from "@/lib/crypto"
import { LIMITS, throttle } from "@/lib/rate-limit"

/**
 * Complete a password reset (mirrors NewPasswordController::store).
 *
 * Verifies the (hashed) token stored in `password_reset_tokens` (60-minute expiry, same
 * as Laravel's default), updates the user's password + remember_token, then
 * consumes the token. Uses a constant-time comparison to avoid token leaks.
 */

const RESET_EXPIRY_MS = 1000 * 60 * 60 // 60 minutes

const schema = z
  .object({
    token: z.string().min(1),
    email: z.string().email(),
    password: z.string().min(8).max(255),
    password_confirmation: z.string().min(1),
  })
  .refine((d) => d.password === d.password_confirmation, {
    message: "The password confirmation does not match.",
    path: ["password_confirmation"],
  })

export const POST = handler(async (req) => {
  // routes/auth.php: `throttle:5,1` on password.store.
  await throttle(req, "reset-password", LIMITS.passwordReset.max, LIMITS.passwordReset.windowSec)
  const data = await parseBody(req, schema)
  const email = data.email.toLowerCase().trim()

  const record = await prisma.passwordResetToken.findUnique({ where: { email } })
  const invalid = () =>
    fail("This password reset token is invalid or has expired.", 422, {
      errors: { email: ["This password reset token is invalid or has expired."] },
    })

  if (!record) return invalid()
  // The table holds sha256(token) — see forgot-password/route.ts.
  if (!timingSafeEqual(record.token, sha256(data.token))) return invalid()
  if (Date.now() - record.created_at.getTime() > RESET_EXPIRY_MS) {
    await prisma.passwordResetToken.delete({ where: { email } }).catch(() => {})
    return invalid()
  }

  const user = await prisma.user.findUnique({ where: { email } })
  if (!user) return invalid()

  const hash = await bcrypt.hash(data.password, 10)
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { password: hash, remember_token: randomToken(30) },
    }),
    prisma.passwordResetToken.delete({ where: { email } }),
  ])

  return ok({ ok: true, message: "Your password has been reset." })
})

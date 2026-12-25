import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail } from "@/lib/api"
import { randomToken } from "@/lib/crypto"
import { env } from "@/lib/env"
import { sendTemplatedMail } from "@/lib/mail-templates"
import { LIMITS, throttle } from "@/lib/rate-limit"
import { magicLinkEnabled } from "./_settings"

/**
 * Send a passwordless sign-in link — mirrors MagicLinkController::send.
 * Honours the `magic_link_enabled` system setting, the `magic_link` mail
 * template, a 15-minute expiry, and never reveals whether the address exists.
 * routes/auth.php: `throttle:5,1`.
 */

const EXPIRES_MINUTES = 15
const schema = z.object({ email: z.string().email() })

export const POST = handler(async (req) => {
  await throttle(req, "magic-link", LIMITS.passwordReset.max, LIMITS.passwordReset.windowSec)

  if (!(await magicLinkEnabled())) {
    return fail("Magic link login is not enabled.", 403, {
      errors: { email: ["Magic link login is not enabled."] },
    })
  }

  const { email } = await parseBody(req, schema)
  const normalized = email.toLowerCase().trim()
  const user = await prisma.user.findUnique({ where: { email: normalized }, select: { id: true } })

  if (user) {
    // One live link per address (Str::random(64) → 64-char token).
    await prisma.magicLink.deleteMany({ where: { email: normalized, used_at: null } })
    const link = await prisma.magicLink.create({
      data: {
        email: normalized,
        token: randomToken(48),
        purpose: "magic_link",
        expires_at: new Date(Date.now() + EXPIRES_MINUTES * 60 * 1000),
      },
    })
    const url = `${env.appUrl}/magic-link/${link.token}`
    await sendTemplatedMail(
      "magic_link",
      normalized,
      { app_name: env.appName, magic_link_url: url, expires_minutes: EXPIRES_MINUTES },
      {
        subject: `Sign in to ${env.appName}`,
        html: `<p>Hello,</p><p>Click the link below to log in to ${env.appName} (expires in ${EXPIRES_MINUTES} minutes):</p><p><a href="${url}">Log in to ${env.appName}</a></p><p>If you did not request this, ignore this email.</p>`,
      }
    )
  }

  return ok({ ok: true, message: "If an account exists for that email, we've sent a magic link." })
})

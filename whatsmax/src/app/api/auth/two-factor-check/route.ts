import bcrypt from "bcryptjs"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok } from "@/lib/api"
import {
  LIMITS,
  clientIp,
  hitLimit,
  limiterKey,
  loginThrottleKey,
  tooManyAttempts,
  tooManyRequests,
} from "@/lib/rate-limit"

/**
 * Pre-flight check used by the login form to decide whether to prompt for a 2FA
 * code before the real NextAuth sign-in. Validates the credentials but mints NO
 * session; it only reveals whether a valid login additionally requires a
 * second factor. Always returns 200 so the client can't distinguish "bad
 * password" from "no 2FA" (the subsequent signIn is the authoritative gate).
 */

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

export const POST = handler(async (req) => {
  const { email, password } = await parseBody(req, schema)
  const normalized = email.toLowerCase().trim()
  const ip = clientIp(req)

  // This endpoint answers "was that password right?" for 2FA accounts, so it is
  // throttled exactly like the login itself (LoginRequest.php:60-84): it honours
  // the login lockout and keeps its own 5-failures-per-minute counter per
  // email|ip. (A separate counter, because the sign-in that follows a failed
  // pre-flight would otherwise count the same wrong password twice.)
  const loginKey = loginThrottleKey(normalized, ip)
  const checkKey = limiterKey("login-check", normalized, ip)
  for (const key of [loginKey, checkKey]) {
    const state = await tooManyAttempts(key, LIMITS.login.max)
    if (state.limited) throw tooManyRequests({ retryAfter: state.retryAfter, limit: LIMITS.login.max })
  }

  const user = await prisma.user.findUnique({
    where: { email: normalized },
    select: { status: true, password: true, two_factor_confirmed_at: true },
  })

  const valid =
    !!user && user.status === "active" && (await bcrypt.compare(password, user.password))
  if (!valid) {
    await hitLimit(checkKey, LIMITS.login.max, LIMITS.login.windowSec)
    return ok({ requiresTwoFactor: false })
  }

  return ok({ requiresTwoFactor: Boolean(user.two_factor_confirmed_at) })
})

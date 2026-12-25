import { z } from "zod"
import { cookies } from "next/headers"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail } from "@/lib/api"
import { getCurrentUser } from "@/lib/session"

/**
 * PUT /currency (CurrencyController::update): the user's DISPLAY currency —
 * UI only, billing currency stays plan-dependent. Must be an enabled
 * `currencies` row. Stored on `users.display_currency` for a signed-in user,
 * otherwise in a cookie (Laravel keeps it in the session).
 */
const schema = z.object({ currency: z.string().trim().min(2).max(10) })

export const PUT = handler(async (req) => {
  const { currency } = await parseBody(req, schema)
  const code = currency.toUpperCase()
  const row = await prisma.currency.findFirst({ where: { code, enabled: true }, select: { code: true } })
  if (!row) {
    return fail("The selected currency is invalid.", 422, {
      errors: { currency: ["The selected currency is invalid."] },
    })
  }

  const user = await getCurrentUser()
  if (user) {
    await prisma.user.update({ where: { id: user.id }, data: { display_currency: row.code } })
  } else {
    const jar = await cookies()
    jar.set("display_currency", row.code, {
      path: "/",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 365,
    })
  }
  return ok({ ok: true, currency: row.code })
})

import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok } from "@/lib/api"
import { getCurrentUser } from "@/lib/session"

/**
 * POST /theme/update (ThemeController::update): persist the signed-in user's
 * theme preference. Guests are ignored without error — the browser keeps the
 * choice in localStorage (next-themes) either way.
 */
const schema = z.object({ theme: z.enum(["light", "dark"]) })

export const POST = handler(async (req) => {
  const { theme } = await parseBody(req, schema)
  const user = await getCurrentUser()
  if (user) {
    await prisma.user.update({ where: { id: user.id }, data: { theme } })
  }
  return ok({ ok: true, theme })
})

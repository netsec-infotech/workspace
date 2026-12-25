import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail } from "@/lib/api"
import { getCurrentUser } from "@/lib/session"
import { LOCALE_COOKIE } from "@/i18n/get-locale"
import { isLocaleEnabled } from "@/i18n/registry"

/**
 * PUT /api/app/locale — port of LocaleController@update (routes/web.php
 * `PUT /locale`, outside the auth group): validates against the enabled
 * locales, persists to users.locale for a signed-in web user and otherwise
 * (guest, admin panel) remembers the choice in the `locale` cookie, which is
 * what getLocaleInfo() reads for them.
 */
const schema = z.object({ locale: z.string().trim().min(2).max(10) })

export const PUT = handler(async (req) => {
  const { locale: raw } = await parseBody(req, schema)
  const locale = raw.toLowerCase()

  if (!(await isLocaleEnabled(locale))) return fail("The selected language is not enabled.", 422)

  const user = await getCurrentUser()
  if (user) await prisma.user.update({ where: { id: user.id }, data: { locale } })

  const res = ok({ locale, persisted: user ? "user" : "cookie" })
  res.headers.append(
    "Set-Cookie",
    `${LOCALE_COOKIE}=${encodeURIComponent(locale)}; Path=/; Max-Age=31536000; SameSite=Lax`
  )
  return res
})

import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { handler, fail, unauthorized } from "@/lib/api"
import { auth } from "@/lib/auth"
import { randomToken } from "@/lib/crypto"
import { logAdmin } from "@/lib/admin-audit"
import { revokeSession } from "@/app/api/auth/session-registry"
import {
  ADMIN_RETURN_PREFIX,
  IMPERSONATION_COOKIE,
  IMPERSONATION_TOKEN_TTL_MS,
  impersonationCookieOptions,
  markerMatchesSession,
  readImpersonationCookie,
} from "@/lib/impersonation"

/**
 * "Return to admin" — mirrors ImpersonationController@stop. Like the Laravel
 * route (`web` + `auth`, no admin guard) it is called by the IMPERSONATED web
 * session, so it deliberately has no requirePermission(): its authority is the
 * encrypted marker cookie set by ClientController@impersonate's port, which
 * must match this exact session. It answers with a one-time admin login token
 * the banner exchanges through the `admin` Credentials provider.
 */
export const POST = handler(async (req) => {
  const session = await auth()
  if (!session?.user) throw unauthorized()

  const marker = await readImpersonationCookie()
  const clear = (res: NextResponse) => {
    res.cookies.set(IMPERSONATION_COOKIE, "", { ...impersonationCookieOptions, maxAge: 0 })
    return res
  }

  // Not impersonating → Laravel just redirects to the admin dashboard.
  if (session.user.guard !== "web" || !markerMatchesSession(marker, session.user)) {
    return clear(NextResponse.json({ impersonating: false, redirect: "/admin" }))
  }

  const admin = await prisma.adminUser.findUnique({ where: { id: marker.admin_id } })
  if (!admin || admin.status !== "ACTIVE") {
    return clear(fail("The admin account is no longer active.", 403))
  }

  const token = randomToken(32)
  await prisma.magicLink.create({
    data: {
      email: `${ADMIN_RETURN_PREFIX}${admin.id}`,
      token,
      purpose: "impersonation_return",
      expires_at: new Date(Date.now() + IMPERSONATION_TOKEN_TTL_MS),
    },
  })

  // Drop the impersonated login from the user's own "Sessions" list.
  if (session.user.sid) await revokeSession(session.user.uid, session.user.sid).catch(() => false)

  await logAdmin(
    admin,
    "impersonation.ended",
    { meta: { actor_admin_id: admin.id, client_id: marker.client_id } },
    req
  )

  return clear(NextResponse.json({ impersonating: true, token, redirect: "/admin/clients" }))
})

import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { handler, fail, notFound, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { randomToken } from "@/lib/crypto"
import { logAdmin } from "@/lib/admin-audit"
import {
  IMPERSONATION_COOKIE,
  IMPERSONATION_TOKEN_TTL_MS,
  encodeImpersonation,
  impersonationCookieOptions,
  readImpersonationCookie,
} from "@/lib/impersonation"

type Ctx = { params: Promise<{ id: string }> }

/**
 * Start impersonation (mirrors ClientController@impersonate): pick the client's
 * primary active user, remember who the admin is (encrypted marker cookie — the
 * port's stand-in for Laravel's `impersonator_admin_id` session keys) and mint a
 * one-time login token. The browser then signs in to the web guard with the
 * token; `POST /api/admin/impersonation/stop` restores the admin session.
 */
export const POST = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("impersonate_clients")
  // No guardDemo(): impersonation start/stop is allowlisted in demo mode — it only
  // switches the session (EnsureNotDemoMode::ALLOWED_ROUTE_NAMES).
  const clientId = numericParam((await ctx.params).id, "Client")

  // "Already impersonating." — a hand-off minted moments ago is still in flight
  // (double click / second tab). An older marker is an abandoned impersonation
  // (the admin signed back in without returning) and is simply replaced.
  const existing = await readImpersonationCookie()
  if (existing && Date.now() - existing.at < IMPERSONATION_TOKEN_TTL_MS) {
    return fail("Already impersonating.", 409)
  }

  const client = await prisma.client.findUnique({ where: { id: clientId }, select: { id: true, name: true } })
  if (!client) throw notFound("Client not found.")

  const target = await prisma.user.findFirst({
    where: { client_id: clientId, status: "active" },
    orderBy: [{ client_role: "asc" }, { created_at: "asc" }], // 'administrator' < 'staff'
  })
  if (!target) return fail("Client has no active users. Add a user first.", 422)

  const token = randomToken(32)
  await prisma.magicLink.create({
    data: {
      email: target.email,
      token,
      purpose: "impersonate",
      expires_at: new Date(Date.now() + IMPERSONATION_TOKEN_TTL_MS),
    },
  })

  await logAdmin(
    admin,
    "impersonation.started",
    { type: "User", id: target.id, meta: { client_id: client.id, client_name: client.name } },
    req
  )

  const res = NextResponse.json({ token, redirect: "/app" })
  res.cookies.set(
    IMPERSONATION_COOKIE,
    encodeImpersonation({
      admin_id: admin.id,
      admin_name: admin.name,
      client_id: client.id,
      client_name: client.name,
      user_id: target.id,
      at: Date.now(),
    }),
    impersonationCookieOptions
  )
  return res
})

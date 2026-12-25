import bcrypt from "bcryptjs"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail } from "@/lib/api"
import { randomToken } from "@/lib/crypto"
import { emitDomainEvent } from "@/lib/bus"
import { sendWelcome } from "@/lib/notifications"

/**
 * Accept a team invitation (mirrors Auth/InvitationController::accept).
 *
 * - Existing user with the invited email → link them to the client + workspace.
 * - New user → create the account (email pre-verified) attached to the client
 *   and the inviter's workspace.
 * Then consume the invitation and return a one-time magic-link `token` the
 * client exchanges for a NextAuth session via signIn("web", { token }).
 */

type Ctx = { params: Promise<{ token: string }> }

const schema = z
  .object({
    name: z.string().trim().min(1).max(255),
    password: z.string().min(8).max(255),
    password_confirmation: z.string().min(1),
  })
  .refine((d) => d.password === d.password_confirmation, {
    message: "The password confirmation does not match.",
    path: ["password_confirmation"],
  })

function mapClientRole(role: string | null | undefined): string {
  return role === "administrator" || role === "owner" ? "administrator" : "staff"
}

export const POST = handler(async (req, ctx: Ctx) => {
  const { token } = await ctx.params

  const invitation = await prisma.invitation.findUnique({ where: { token } })
  const invalid = () => fail("This invitation is invalid or has expired.", 422)
  if (!invitation) return invalid()
  if (invitation.accepted_at || invitation.expires_at < new Date()) return invalid()

  const body = await parseBody(req, schema)
  const email = invitation.email.toLowerCase().trim()
  const clientRole = mapClientRole(invitation.client_role || invitation.role)
  const membershipRole = invitation.role || clientRole

  // Resolve the target workspace from the inviter (fall back to client owner).
  let workspaceId: number | null = null
  if (invitation.invited_by) {
    const inviter = await prisma.user.findUnique({
      where: { id: invitation.invited_by },
      select: { workspace_id: true },
    })
    workspaceId = inviter?.workspace_id ?? null
  }
  if (!workspaceId && invitation.client_id) {
    const ws = await prisma.workspace.findFirst({
      where: { client_id: invitation.client_id },
      select: { id: true },
      orderBy: { id: "asc" },
    })
    workspaceId = ws?.id ?? null
  }

  const existing = await prisma.user.findUnique({ where: { email } })

  const user = await prisma.$transaction(async (tx) => {
    let u = existing
    if (u) {
      // Link an existing account to the client / workspace if not already set.
      const data: Record<string, unknown> = {}
      if (invitation.client_id && !u.client_id) {
        data.client_id = invitation.client_id
        data.client_role = clientRole
      }
      if (workspaceId && !u.workspace_id) data.workspace_id = workspaceId
      if (Object.keys(data).length) {
        u = await tx.user.update({ where: { id: u.id }, data })
      }
    } else {
      const hash = await bcrypt.hash(body.password, 10)
      u = await tx.user.create({
        data: {
          name: body.name,
          email,
          password: hash,
          role: "client",
          status: "active",
          client_id: invitation.client_id,
          client_role: clientRole,
          workspace_id: workspaceId,
          email_verified_at: new Date(),
        },
      })
    }

    if (workspaceId) {
      await tx.workspaceUser.upsert({
        where: { workspace_id_user_id: { workspace_id: workspaceId, user_id: u.id } },
        create: { workspace_id: workspaceId, user_id: u.id, role: membershipRole },
        update: {},
      })
    }

    await tx.invitation.update({
      where: { id: invitation.id },
      data: { accepted_at: new Date() },
    })

    return u
  })

  if (!existing) {
    await emitDomainEvent("user.registered", {
      userId: user.id,
      email: user.email,
      via: "invitation",
    })
    // SendWelcomeNotification (Registered listener).
    await sendWelcome(user.id)
  }

  // Mint a one-time login token so the browser can start a session.
  const loginToken = randomToken(24)
  await prisma.magicLink.create({
    data: {
      email: user.email,
      token: loginToken,
      purpose: "invitation",
      expires_at: new Date(Date.now() + 5 * 60 * 1000),
    },
  })

  return ok({ ok: true, token: loginToken })
})

import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, created, fail } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { randomToken } from "@/lib/crypto"
import { sendTemplatedMail } from "@/lib/mail-templates"
import { env } from "@/lib/env"
import { requireManager } from "../_shared"

/**
 * Invite a team member by email. Creates an Invitation (token, +7 day expiry,
 * client_id from the inviter) and "sends" it via the mailer (log transport in
 * dev). Mirrors Client/InvitationController: administrators only, and the token
 * travels solely in the email — it authenticates whoever presents it on
 * /accept-invitation, so it is never returned to the inviter.
 */

const schema = z.object({
  email: z.string().email().max(255),
  role: z.enum(["administrator", "staff", "member"]).default("member"),
})

export const POST = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  await requireManager(user.id, workspaceId)
  const body = await parseBody(req, schema)
  const email = body.email.toLowerCase().trim()

  const existing = await prisma.invitation.findFirst({
    where: {
      email,
      client_id: user.client_id ?? null,
      accepted_at: null,
      expires_at: { gt: new Date() },
    },
  })
  if (existing) {
    return fail("An invitation has already been sent to this email.", 422, {
      errors: { email: ["An invitation has already been sent to this email."] },
    })
  }

  const token = randomToken(24)
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

  const invitation = await prisma.invitation.create({
    data: {
      email,
      role: body.role,
      client_role: body.role,
      token,
      invited_by: user.id,
      client_id: user.client_id ?? null,
      expires_at: expiresAt,
    },
    select: {
      id: true,
      email: true,
      role: true,
      expires_at: true,
      created_at: true,
    },
  })

  const inviteUrl = `${env.appUrl}/accept-invitation/${token}`

  // InvitationController@store: the mail names the client (organisation),
  // falling back to the app name for a user without a client row.
  const client = user.client_id
    ? await prisma.client.findUnique({ where: { id: user.client_id }, select: { name: true } })
    : null
  const organizationName = client?.name?.trim() || env.appName

  await sendTemplatedMail(
    "team_invitation",
    email,
    {
      inviter_name: user.name,
      organization_name: organizationName,
      invitation_url: inviteUrl,
      expires_days: 7,
    },
    {
      subject: `You've been invited to join ${organizationName}`,
      html: `<p>${user.name} invited you to join <strong>${organizationName}</strong> on ${env.appName}.</p><p><a href="${inviteUrl}">Accept the invitation</a></p>`,
    }
  )

  return created({
    id: invitation.id,
    email: invitation.email,
    role: invitation.role,
    expires_at: invitation.expires_at.toISOString(),
    created_at: invitation.created_at.toISOString(),
  })
})

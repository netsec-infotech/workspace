import { prisma } from "@/lib/db"
import { handler, noContent, notFound, forbidden, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"

/** Revoke a pending invitation. Only the inviter (same client) may revoke. */

type Ctx = { params: Promise<{ id: string }> }

export const DELETE = handler(async (_req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const { id } = await ctx.params

  const invitation = await prisma.invitation.findUnique({
    where: { id: numericParam(id, "Invitation") },
    select: { id: true, invited_by: true, client_id: true },
  })
  if (!invitation) throw notFound("Invitation not found.")

  // Same-client revocation only counts when there *is* a client: two
  // independent tenants both have client_id = null, and treating null as a
  // match would let either revoke the other's invitations.
  const sameClient = user.client_id != null && invitation.client_id === user.client_id
  if (invitation.invited_by !== user.id && !sameClient) {
    throw forbidden()
  }

  await prisma.invitation.delete({ where: { id: invitation.id } })
  return noContent()
})

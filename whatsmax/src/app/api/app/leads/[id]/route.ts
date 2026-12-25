import { handler, noContent, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { prisma } from "@/lib/db"

type Ctx = { params: Promise<{ id: string }> }

export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params
  const leadId = numericParam(id, "Lead")

  const lead = await prisma.lead.findFirst({
    where: { id: leadId, workspace_id: workspaceId },
    select: { id: true },
  })
  if (!lead) throw notFound("Lead not found.")

  await prisma.lead.delete({ where: { id: lead.id } })
  return noContent()
})

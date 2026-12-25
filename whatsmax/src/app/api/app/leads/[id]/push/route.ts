import { handler, ok, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { prisma } from "@/lib/db"
import { pushToContacts } from "@/modules/leads/services/lead-service"

type Ctx = { params: Promise<{ id: string }> }

export const POST = handler(async (_req, ctx: Ctx) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params
  const leadId = numericParam(id, "Lead")

  const lead = await prisma.lead.findFirst({
    where: { id: leadId, workspace_id: workspaceId },
    select: { id: true },
  })
  if (!lead) throw notFound("Lead not found.")

  const result = await pushToContacts(workspaceId, [leadId], user.id)
  return ok(result)
})

import { z } from "zod"
import { handler, parseBody, ok, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { prisma } from "@/lib/db"
import { moveLead } from "@/modules/leads/services/pipeline-manager"

type Ctx = { params: Promise<{ lead: string }> }

const moveSchema = z.object({
  stage_id: z.coerce.number().int().positive(),
  position: z.coerce.number().int().min(0),
})

/** Port of LeadPipelineController@move. */
export const PUT = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { lead: leadParam } = await ctx.params
  const data = await parseBody(req, moveSchema)

  const lead = await prisma.lead.findFirst({
    where: { id: numericParam(leadParam, "Lead"), workspace_id: workspaceId },
  })
  if (!lead) throw notFound("Lead not found.")

  const stage = await prisma.leadPipelineStage.findFirst({
    where: { id: data.stage_id, workspace_id: workspaceId },
  })
  if (!stage) throw notFound("Stage not found.")

  return ok(await moveLead(lead, stage, data.position))
})

import { z } from "zod"
import { handler, parseBody, ok, notFound, numericParam, HttpError } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { prisma } from "@/lib/db"
import { STAGE_COLORS, deleteStage } from "@/modules/leads/services/pipeline-manager"

type Ctx = { params: Promise<{ id: string }> }

const updateSchema = z.object({
  name: z.string().trim().min(1).max(128),
  color: z.enum(STAGE_COLORS),
  is_won: z.coerce.boolean().optional().default(false),
  is_lost: z.coerce.boolean().optional().default(false),
})

/** Every stage lookup goes through this, so a cross-workspace id 404s. */
async function ownedStage(workspaceId: number, id: string) {
  const stage = await prisma.leadPipelineStage.findFirst({
    where: { id: numericParam(id, "Stage"), workspace_id: workspaceId },
  })
  if (!stage) throw notFound("Stage not found.")
  return stage
}

/** Port of LeadPipelineController@updateStage. */
export const PUT = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params
  const stage = await ownedStage(workspaceId, id)
  const data = await parseBody(req, updateSchema)

  return ok(await prisma.leadPipelineStage.update({ where: { id: stage.id }, data }))
})

/** Port of LeadPipelineController@destroyStage — leads move to the fallback. */
export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params
  const stage = await ownedStage(workspaceId, id)

  // A board with no columns has nowhere to put leads and no way back.
  const fallback = await prisma.leadPipelineStage.findFirst({
    where: { workspace_id: workspaceId, id: { not: stage.id } },
    orderBy: [{ position: "asc" }, { id: "asc" }],
  })
  if (!fallback) {
    throw new HttpError(422, "Validation failed.", {
      errors: { stage: ["You cannot delete your only stage."] },
    })
  }

  await deleteStage(stage, fallback)
  // LeadPipelineController@destroyStage names the stage the leads moved to.
  return ok({
    message: `Stage deleted. Its leads moved to ${fallback.name}.`,
    fallback: { id: fallback.id, name: fallback.name },
  })
})

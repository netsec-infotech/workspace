import { z } from "zod"
import { handler, parseBody, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { prisma } from "@/lib/db"
import { STAGE_COLORS, nextStagePosition } from "@/modules/leads/services/pipeline-manager"

const storeSchema = z.object({
  name: z.string().trim().min(1).max(128),
  color: z.enum(STAGE_COLORS),
  is_won: z.coerce.boolean().optional().default(false),
  is_lost: z.coerce.boolean().optional().default(false),
})

/** Port of LeadPipelineController@storeStage. */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, storeSchema)

  const stage = await prisma.leadPipelineStage.create({
    data: { ...data, workspace_id: workspaceId, position: await nextStagePosition(workspaceId) },
  })

  return created(stage)
})

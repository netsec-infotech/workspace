import { z } from "zod"
import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { prisma } from "@/lib/db"
import { reorderStages } from "@/modules/leads/services/pipeline-manager"

const reorderSchema = z.object({
  ids: z.array(z.coerce.number().int().positive()).min(1),
})

/** Port of LeadPipelineController@reorderStages. */
export const PUT = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { ids } = await parseBody(req, reorderSchema)

  // Scope to this workspace's stages so a foreign id can't be renumbered.
  const owned = await prisma.leadPipelineStage.findMany({
    where: { workspace_id: workspaceId, id: { in: ids } },
    select: { id: true },
  })
  const ownedIds = new Set(owned.map((s) => s.id))

  await reorderStages(
    workspaceId,
    ids.filter((id) => ownedIds.has(id))
  )

  return ok({ ok: true })
})

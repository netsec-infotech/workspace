import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { assertWorkspaceAccess } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"

/**
 * Confirm the user may access the target workspace and persist it as their
 * default on the users row. The active workspace also lives on the session JWT —
 * the client performs `useSession().update({ workspaceId })` after this returns.
 */

const schema = z.object({
  workspace_id: z.coerce.number().int().positive(),
})

export const POST = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const { workspace_id } = await parseBody(req, schema)

  await assertWorkspaceAccess(workspace_id)

  await prisma.user.update({
    where: { id: user.id },
    data: { workspace_id },
  })

  return ok({ workspaceId: workspace_id })
})

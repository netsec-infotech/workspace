import { z } from "zod"
import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { pushToContacts } from "@/modules/leads/services/lead-service"

const pushSchema = z.object({
  ids: z.array(z.coerce.number().int()).min(1),
})

export const POST = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { ids } = await parseBody(req, pushSchema)
  const result = await pushToContacts(workspaceId, ids, user.id)
  return ok(result)
})

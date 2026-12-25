import { z } from "zod"
import { handler, parseQuery, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { listLeads, maskLead } from "@/modules/leads/services/lead-service"

const querySchema = z.object({
  search: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
  perPage: z.coerce.number().int().min(1).max(100).optional(),
})

export const GET = handler(async (req) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const q = parseQuery(req, querySchema)
  const result = await listLeads(workspaceId, q)
  // Lead::demoMask — Laravel masks in the model, so every output is masked.
  return ok({ ...result, data: result.data.map(maskLead) })
})

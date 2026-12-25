import { z } from "zod"
import { handler, parseQuery, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { listJobs } from "@/modules/leads/services/lead-service"

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).optional(),
})

export const GET = handler(async (req) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { limit } = parseQuery(req, querySchema)
  const jobs = await listJobs(workspaceId, limit ?? 10)
  return ok(jobs)
})

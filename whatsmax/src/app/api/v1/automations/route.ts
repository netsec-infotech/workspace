import { prisma } from "@/lib/db"
import { handler, ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { iso } from "../_lib/resources"

/** GET /api/v1/automations — the workspace's automations. */
export const GET = handler(async (req) => {
  const { workspaceId } = await requireBearer(req, "automations:write")
  const rows = await prisma.automation.findMany({
    where: { workspace_id: workspaceId },
    orderBy: { id: "desc" },
  })
  return ok({
    data: rows.map((a) => ({
      id: a.id,
      name: a.name,
      status: a.status,
      trigger_type: a.trigger_type,
      run_count: a.run_count,
      created_at: iso(a.created_at),
    })),
  })
})

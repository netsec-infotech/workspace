import { handler, ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { listAccounts } from "@/modules/social/services/social-service"
import { iso } from "../../_lib/resources"

/** GET /api/v1/social/accounts — active connected social accounts. */
export const GET = handler(async (req) => {
  const { workspaceId } = await requireBearer(req, "social:write")
  const accounts = await listAccounts(workspaceId, true)
  return ok({
    data: accounts.map((a) => ({
      id: a.id,
      network: a.network,
      name: a.name,
      picture_url: a.picture_url,
      created_at: iso(a.created_at),
    })),
  })
})

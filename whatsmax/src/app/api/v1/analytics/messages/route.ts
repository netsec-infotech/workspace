import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { messageVolumeByChannel, rangeParams } from "../../_lib/analytics"
import { v1Handler } from "../../_lib/http"

/** GET /api/v1/analytics/messages — daily message volume by channel. */
export const GET = v1Handler(async (req) => {
  const { workspaceId } = await requireBearer(req, "analytics:read")
  const [from, to] = rangeParams(new URL(req.url))
  return ok({
    data: await messageVolumeByChannel(workspaceId, from, to),
    meta: { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) },
  })
})

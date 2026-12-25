import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import {
  conversationsResolvedOverTime,
  conversationChannelMix,
  rangeParams,
} from "../../_lib/analytics"
import { v1Handler } from "../../_lib/http"

/** GET /api/v1/analytics/conversations — resolved-over-time + channel mix. */
export const GET = v1Handler(async (req) => {
  const { workspaceId } = await requireBearer(req, "analytics:read")
  const [from, to] = rangeParams(new URL(req.url))
  const [over_time, channel_mix] = await Promise.all([
    conversationsResolvedOverTime(workspaceId, from, to),
    conversationChannelMix(workspaceId, from, to),
  ])
  return ok({
    data: { over_time, channel_mix },
    meta: { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) },
  })
})

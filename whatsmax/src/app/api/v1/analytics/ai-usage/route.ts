import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { aiKpis, aiUsageByDay, aiUsageByModel, rangeParams } from "../../_lib/analytics"
import { v1Handler } from "../../_lib/http"

/** GET /api/v1/analytics/ai-usage — AI KPIs + token usage by day and model. */
export const GET = v1Handler(async (req) => {
  const { workspaceId } = await requireBearer(req, "analytics:read")
  const [from, to] = rangeParams(new URL(req.url))
  const [kpis, tokens_by_day, tokens_by_model] = await Promise.all([
    aiKpis(workspaceId, from, to),
    aiUsageByDay(workspaceId, from, to),
    aiUsageByModel(workspaceId, from, to),
  ])
  return ok({
    data: { kpis, tokens_by_day, tokens_by_model },
    meta: { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) },
  })
})

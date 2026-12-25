import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { TOKEN_ABILITY_LABELS } from "@/modules/developer/constants"
import { v1Handler } from "../_lib/http"

/** GET /api/v1/token-scopes — available ability scopes + labels for the UI. */
export const GET = v1Handler(async (req) => {
  await requireBearer(req)
  return ok({
    data: Object.entries(TOKEN_ABILITY_LABELS).map(([scope, label]) => ({ scope, label })),
  })
})

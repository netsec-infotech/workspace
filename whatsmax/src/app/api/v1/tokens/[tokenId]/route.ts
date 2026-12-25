import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { TOKENABLE_TYPE } from "@/modules/developer/constants"
import { v1Handler, apiError, idParam } from "../../_lib/http"

type Ctx = { params: Promise<{ tokenId: string }> }

/** DELETE /api/v1/tokens/{tokenId} — revoke a personal access token. */
export const DELETE = v1Handler(async (req, ctx: Ctx) => {
  const { user } = await requireBearer(req)
  guardDemo()
  const { tokenId } = await ctx.params

  const result = await prisma.personalAccessToken.deleteMany({
    where: { id: idParam(tokenId, "Token"), tokenable_type: TOKENABLE_TYPE, tokenable_id: user.id },
  })
  if (result.count === 0) throw apiError(404, "Token not found.")
  return ok({ ok: true })
})

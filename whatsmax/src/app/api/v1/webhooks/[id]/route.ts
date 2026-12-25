import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { v1Handler, apiError, idParam } from "../../_lib/http"

type Ctx = { params: Promise<{ id: string }> }

/** DELETE /api/v1/webhooks/{id} — remove an outbound webhook endpoint. */
export const DELETE = v1Handler(async (req, ctx: Ctx) => {
  const { user } = await requireBearer(req, "webhooks:write")
  guardDemo()
  const { id } = await ctx.params

  const result = await prisma.webhookEndpoint.deleteMany({
    where: { id: idParam(id, "Webhook"), user_id: user.id },
  })
  if (result.count === 0) throw apiError(404, "Webhook endpoint not found.")
  return ok({ ok: true })
})

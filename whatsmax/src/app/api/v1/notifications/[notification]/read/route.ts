import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { TOKENABLE_TYPE } from "@/modules/developer/constants"
import { v1Handler, abortError } from "../../../_lib/http"

type Ctx = { params: Promise<{ notification: string }> }

/** POST /api/v1/notifications/{notification}/read — mark one notification read. */
export const POST = v1Handler(async (req, ctx: Ctx) => {
  const { user } = await requireBearer(req)
  guardDemo() // the route sits in the `demo` middleware group (routes/api.php)
  const { notification } = await ctx.params

  const row = await prisma.notification.findFirst({
    where: { id: notification, notifiable_type: TOKENABLE_TYPE, notifiable_id: user.id },
  })
  // findOrFail() → framework 404 (`message` key).
  if (!row) throw abortError(404, "Notification not found.")

  if (!row.read_at) {
    await prisma.notification.update({ where: { id: row.id }, data: { read_at: new Date() } })
  }
  return ok({ ok: true })
})

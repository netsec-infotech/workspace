import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { userPayload } from "../../_lib/mobile"
import { mobileHandler } from "../../_lib/http"

/** GET /api/v1/auth/me — the authenticated agent profile + workspace. */
export const GET = mobileHandler(async (req) => {
  const { user } = await requireBearer(req)
  const workspace = user.workspace_id
    ? await prisma.workspace.findUnique({ where: { id: user.workspace_id }, select: { id: true, name: true } })
    : null
  return ok(await userPayload(user, workspace))
})

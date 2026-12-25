import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { mobileHandler } from "../../../_lib/http"

/** GET /api/v1/mobile/inbox/labels — workspace inbox labels. */
export const GET = mobileHandler(async (req) => {
  const { workspaceId } = await requireBearer(req)
  const labels = await prisma.inboxLabel.findMany({
    where: { workspace_id: workspaceId },
    orderBy: { name: "asc" },
    select: { id: true, name: true, color: true },
  })
  return ok({ data: labels })
})

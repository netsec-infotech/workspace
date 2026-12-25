import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { mobileHandler } from "../../../_lib/http"

/** GET /api/v1/mobile/inbox/templates — approved WhatsApp templates. */
export const GET = mobileHandler(async (req) => {
  const { workspaceId } = await requireBearer(req)
  const templates = await prisma.whatsappTemplate.findMany({
    where: { workspace_id: workspaceId, status: "APPROVED" },
    orderBy: { name: "asc" },
    select: { id: true, name: true, language: true, category: true, components: true },
  })
  return ok({ data: templates })
})

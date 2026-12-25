import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { mobileHandler } from "../../../_lib/http"

/** GET /api/v1/mobile/inbox/canned-replies — searchable canned replies. */
export const GET = mobileHandler(async (req) => {
  const { workspaceId } = await requireBearer(req)
  const search = new URL(req.url).searchParams.get("search")

  const where: Prisma.InboxCannedReplyWhereInput = { workspace_id: workspaceId }
  if (search) {
    where.OR = [{ shortcut: { contains: search } }, { body: { contains: search } }]
  }

  const replies = await prisma.inboxCannedReply.findMany({
    where,
    orderBy: { shortcut: "asc" },
    select: { id: true, shortcut: true, body: true },
  })
  return ok({ data: replies })
})

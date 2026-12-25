import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { segmentContactWhere } from "@/modules/shared/services/segment-service"
import { serializeContact } from "../../../_lib/resources"
import { v1Handler, apiError, idParam } from "../../../_lib/http"
import { pageParam, requestPath, resourceCollection } from "../../../_lib/pagination"

const CONTACT_INCLUDE = { tagPivots: { include: { tag: true } } }
type Ctx = { params: Promise<{ id: string }> }

/** GET /api/v1/segments/{id}/contacts — members of a segment (static + dynamic). */
export const GET = v1Handler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req, "contacts:read")
  const { id } = await ctx.params

  const segment = await prisma.segment.findFirst({
    where: { id: idParam(id, "Segment"), workspace_id: workspaceId },
  })
  if (!segment) throw apiError(404, "Segment not found.")

  const perPage = 25
  const page = pageParam(req)
  const where = { ...segmentContactWhere(segment), deleted_at: null }

  const [total, rows] = await Promise.all([
    prisma.contact.count({ where }),
    prisma.contact.findMany({
      where,
      include: CONTACT_INCLUDE,
      orderBy: { id: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
  ])

  return ok(
    resourceCollection(await Promise.all(rows.map(serializeContact)), {
      page,
      perPage,
      total,
      path: requestPath(req),
    })
  )
})

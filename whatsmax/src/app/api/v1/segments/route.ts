import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { ok, created } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { serializeSegment } from "../_lib/resources"
import { v1Handler, parseInput } from "../_lib/http"
import { pageParam, requestPath, resourceCollection } from "../_lib/pagination"
import { segmentCreateSchema } from "../_lib/schemas"

/** GET /api/v1/segments — paginated segments (25/page). */
export const GET = v1Handler(async (req) => {
  const { workspaceId } = await requireBearer(req, "contacts:read")
  const perPage = 25
  const page = pageParam(req)
  const where = { workspace_id: workspaceId }

  const [total, rows] = await Promise.all([
    prisma.segment.count({ where }),
    prisma.segment.findMany({
      where,
      orderBy: { id: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
  ])

  return ok(resourceCollection(rows.map(serializeSegment), { page, perPage, total, path: requestPath(req) }))
})

/** POST /api/v1/segments — create a static or dynamic segment. */
export const POST = v1Handler(async (req) => {
  const { workspaceId } = await requireBearer(req, "contacts:write")
  guardDemo()
  const data = await parseInput(req, segmentCreateSchema)

  const segment = await prisma.segment.create({
    data: {
      workspace_id: workspaceId,
      name: data.name,
      type: (data.type ?? "static") as "static" | "dynamic",
      rules_json: (data.rules ?? undefined) as Prisma.InputJsonValue,
      contact_count: 0,
    },
  })
  return created({ data: serializeSegment(segment) })
})

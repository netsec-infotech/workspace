import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created, HttpError } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { segmentCreateSchema } from "@/modules/shared/schemas"
import {
  materialiseSegment,
  validateSegmentRules,
} from "@/modules/shared/services/segment-service"

export const GET = handler(async () => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const segments = await prisma.segment.findMany({
    where: { workspace_id: workspaceId },
    // SegmentController::index → latest()
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
  })
  return ok(segments)
})

export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, segmentCreateSchema)

  // Un-evaluable operator/value pairs are a validation error, not a 500.
  const ruleErrors = data.type === "dynamic" ? validateSegmentRules(data.rules_json) : []
  if (ruleErrors.length) {
    throw new HttpError(422, ruleErrors[0], { errors: { rules_json: ruleErrors } })
  }

  const segment = await prisma.segment.create({
    data: {
      workspace_id: workspaceId,
      name: data.name,
      type: data.type,
      rules_json: (data.rules_json ?? undefined) as never,
    },
  })

  if (segment.type === "dynamic") {
    await materialiseSegment(segment)
  }

  const fresh = await prisma.segment.findUnique({ where: { id: segment.id } })
  return created(fresh)
})

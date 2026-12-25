import { prisma } from "@/lib/db"
import {
  handler,
  parseBody,
  ok,
  noContent,
  notFound,
  numericParam,
  HttpError,
} from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { segmentUpdateSchema } from "@/modules/shared/schemas"
import {
  materialiseSegment,
  validateSegmentRules,
} from "@/modules/shared/services/segment-service"

type Ctx = { params: Promise<{ id: string }> }

async function findSegment(workspaceId: number, id: number) {
  const segment = await prisma.segment.findFirst({ where: { id, workspace_id: workspaceId } })
  if (!segment) throw notFound("Segment not found.")
  return segment
}

export const PUT = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Segment")
  const current = await findSegment(workspaceId, id)

  // `type` is immutable (SegmentController::update validates name + rules_json only).
  const data = await parseBody(req, segmentUpdateSchema)

  const ruleErrors =
    current.type === "dynamic" && data.rules_json ? validateSegmentRules(data.rules_json) : []
  if (ruleErrors.length) {
    throw new HttpError(422, ruleErrors[0], { errors: { rules_json: ruleErrors } })
  }
  const segment = await prisma.segment.update({
    where: { id },
    data: {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.rules_json !== undefined
        ? { rules_json: (data.rules_json ?? undefined) as never }
        : {}),
    },
  })

  if (segment.type === "dynamic") {
    await materialiseSegment(segment)
  }

  const fresh = await prisma.segment.findUnique({ where: { id } })
  return ok(fresh)
})

export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Segment")
  await findSegment(workspaceId, id)
  await prisma.segmentContact.deleteMany({ where: { segment_id: id } })
  await prisma.segment.delete({ where: { id } })
  return noContent()
})

import { prisma } from "@/lib/db"
import { handler, parseBody, ok, HttpError } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { bulkDeleteSchema, gridImportSchema } from "@/modules/shared/schemas"
import { importGridRows } from "@/modules/shared/services/contact-service"

/**
 * POST /api/app/contacts/bulk — the bulk-import GRID submit.
 * Ports ContactController::bulkStore: max 500 rows, per-row tag / static
 * segment must belong to the workspace, rows without a phone are dropped and
 * an all-empty sheet is a 422.
 */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const body = await parseBody(req, gridImportSchema)

  const tagIds = [...new Set(body.rows.map((r) => r.tag_id).filter((v): v is number => !!v))]
  const segmentIds = [
    ...new Set(body.rows.map((r) => r.segment_id).filter((v): v is number => !!v)),
  ]
  const [tagCount, segmentCount] = await Promise.all([
    tagIds.length
      ? prisma.contactTag.count({ where: { workspace_id: workspaceId, id: { in: tagIds } } })
      : 0,
    segmentIds.length
      ? prisma.segment.count({
          where: { workspace_id: workspaceId, type: "static", id: { in: segmentIds } },
        })
      : 0,
  ])
  if (tagCount !== tagIds.length) {
    const message = "The selected tag is invalid."
    throw new HttpError(422, message, { errors: { rows: [message] } })
  }
  if (segmentCount !== segmentIds.length) {
    const message = "The selected segment is invalid."
    throw new HttpError(422, message, { errors: { rows: [message] } })
  }

  const rows = body.rows.filter((r) => (r.phone_e164 ?? "").trim() !== "")
  if (rows.length === 0) {
    const message =
      "Add at least one row with a phone number in international format (e.g. +1…)."
    throw new HttpError(422, message, { errors: { rows: [message] } })
  }

  const stats = await importGridRows(workspaceId, rows)
  return ok({
    ...stats,
    message: `Bulk import finished: ${stats.created} created, ${stats.updated} updated, ${stats.skipped} skipped.`,
  })
})

export const DELETE = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuids } = await parseBody(req, bulkDeleteSchema)

  const result = await prisma.contact.updateMany({
    where: { workspace_id: workspaceId, uuid: { in: uuids }, deleted_at: null },
    data: { deleted_at: new Date() },
  })
  return ok({ deleted: result.count })
})

import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { bulkSegmentsSchema } from "@/modules/shared/schemas"
import {
  assertStaticSegments,
  bulkSegmentContacts,
} from "@/modules/shared/services/contact-service"

/**
 * POST /api/app/contacts/bulk-segments — add / remove the selected contacts
 * to / from static segments. Ports ContactController::bulkSegments
 * (ContactController.php:359-409); foreign or dynamic segment ids are a 422.
 */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuids, action, segment_ids } = await parseBody(req, bulkSegmentsSchema)

  const segmentIds = await assertStaticSegments(workspaceId, segment_ids)
  const count = await bulkSegmentContacts(workspaceId, uuids, action, segmentIds)
  return ok({ updated: count, message: `Segments updated for ${count} contact(s).` })
})

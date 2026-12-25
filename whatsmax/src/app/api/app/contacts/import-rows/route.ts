import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { wizardImportSchema } from "@/modules/shared/schemas"
import { assertStaticSegments, bulkImport } from "@/modules/shared/services/contact-service"

/**
 * POST /api/app/contacts/import-rows — chunked JSON import used by the CSV
 * wizard (max 500 rows per request; the wizard sends 250 and up to 10,000 in
 * total, with progress + cancel between chunks). Rows arrive keyed by
 * canonical field name; returns per-chunk stats incl. up to 25 row errors.
 * Optional tag_names / segment_ids are applied to every imported contact.
 * Ports ContactController::importRows (ContactController.php:243-265).
 */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const body = await parseBody(req, wizardImportSchema)

  const segmentIds = await assertStaticSegments(workspaceId, body.segment_ids ?? [])
  const stats = await bulkImport(workspaceId, body.rows, {
    tagNames: body.tag_names ?? [],
    segmentIds,
  })
  return ok(stats)
})

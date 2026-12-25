import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { bulkTagsSchema } from "@/modules/shared/schemas"
import { bulkTagContacts } from "@/modules/shared/services/contact-service"

/**
 * POST /api/app/contacts/bulk-tags — add / remove tags on the selected
 * contacts. Ports ContactController::bulkTags (ContactController.php:308-357).
 */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuids, action, tag_names } = await parseBody(req, bulkTagsSchema)

  const count = await bulkTagContacts(workspaceId, uuids, action, tag_names)
  return ok({ updated: count, message: `Tags updated for ${count} contact(s).` })
})

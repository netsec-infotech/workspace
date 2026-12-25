import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { connectMessengerManual } from "@/modules/inbox/services/meta-connect"
import { manualSocialSchema } from "../schema"

/**
 * POST /api/app/inbox/setup/manual/messenger
 * Mirrors InboxSetupController@manualMessenger — connect with a Page ID + access token pasted
 * from the user's own Meta App; the token is validated against Graph first.
 */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, manualSocialSchema)
  return ok(await connectMessengerManual(workspaceId, data.page_id, data.access_token))
})

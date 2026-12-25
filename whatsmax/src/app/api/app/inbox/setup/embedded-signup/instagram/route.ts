import { z } from "zod"
import { handler, parseBody, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { connectInstagramEmbedded } from "@/modules/inbox/services/meta-connect"

/**
 * POST /api/app/inbox/setup/embedded-signup/instagram
 * Mirrors InboxSetupController@embeddedSignupInstagram — exchange the Facebook Login for Business
 * code, connect every eligible page and wire the app + page webhook subscriptions.
 */
const schema = z.object({ code: z.string().min(1).max(2048) })

export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { code } = await parseBody(req, schema)
  return ok(await connectInstagramEmbedded(workspaceId, code))
})

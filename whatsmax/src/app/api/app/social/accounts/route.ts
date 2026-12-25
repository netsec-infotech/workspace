import { handler, parseBody, ok, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { manualConnectSchema } from "@/modules/social/schemas"
import { listAccounts } from "@/modules/social/services/social-service"
import { manualConnect } from "@/modules/social/services/manual-connect"

export const GET = handler(async () => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const accounts = await listAccounts(workspaceId)
  return ok(accounts)
})

/**
 * Manual connect — SocialAccountController@manualConnect with the network in
 * the body (`/accounts/manual/{network}` is the path-style twin). The pasted
 * token is verified against the platform before anything is stored.
 */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, manualConnectSchema)
  return created(await manualConnect(workspaceId, data.network, data))
})

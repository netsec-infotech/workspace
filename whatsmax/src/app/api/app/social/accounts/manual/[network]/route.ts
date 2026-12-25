import { handler, created, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { manualConnectSchema, SOCIAL_NETWORKS } from "@/modules/social/schemas"
import { manualConnect } from "@/modules/social/services/manual-connect"

type Ctx = { params: Promise<{ network: string }> }

/** POST /accounts/manual/{network} — mirrors SocialAccountController@manualConnect. */
export const POST = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { network } = await ctx.params
  if (!(SOCIAL_NETWORKS as readonly string[]).includes(network)) throw notFound()

  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    raw = {}
  }
  const data = manualConnectSchema.parse({ ...(raw as Record<string, unknown>), network })
  return created(await manualConnect(workspaceId, data.network, data))
})

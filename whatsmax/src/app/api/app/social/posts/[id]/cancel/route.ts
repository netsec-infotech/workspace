import { handler, ok, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { cancelPost } from "@/modules/social/services/social-service"

type Ctx = { params: Promise<{ id: string }> }

/** Cancel a scheduled post, moving it back to draft (SocialPostController@cancel). */
export const POST = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params
  const post = await cancelPost(workspaceId, numericParam(id, "Social post"))
  return ok(post)
})

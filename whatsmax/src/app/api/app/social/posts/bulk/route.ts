import { handler, parseBody, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { bulkStoreSchema } from "@/modules/social/schemas"
import { bulkCreatePosts } from "@/modules/social/services/social-service"

/** Bulk-create up to 14 posts from the AI planner (SocialPostController@bulkStore). */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, bulkStoreSchema)
  const result = await bulkCreatePosts(workspaceId, data.posts)
  return created({ success: true, ...result })
})

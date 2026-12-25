import { handler, parseBody, ok, noContent, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { updatePostSchema } from "@/modules/social/schemas"
import { findPost, updatePost, deletePost } from "@/modules/social/services/social-service"

type Ctx = { params: Promise<{ id: string }> }

export const GET = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params
  const post = await findPost(workspaceId, numericParam(id, "Social post"))
  return ok(post)
})

export const PUT = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params
  const data = await parseBody(req, updatePostSchema)
  const post = await updatePost(workspaceId, numericParam(id, "Social post"), data)
  return ok(post)
})

export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params
  await deletePost(workspaceId, numericParam(id, "Social post"))
  return noContent()
})

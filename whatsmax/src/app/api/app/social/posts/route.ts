import { z } from "zod"
import { handler, parseBody, parseQuery, ok, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { createPostSchema } from "@/modules/social/schemas"
import { createPost, listPosts } from "@/modules/social/services/social-service"

const querySchema = z.object({
  status: z.string().optional(),
  network: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
  perPage: z.coerce.number().int().min(1).max(100).optional(),
})

export const GET = handler(async (req) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const q = parseQuery(req, querySchema)
  const result = await listPosts(workspaceId, q)
  return ok(result)
})

export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, createPostSchema)
  const post = await createPost(workspaceId, data)
  return created(post)
})

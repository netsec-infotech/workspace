import { z } from "zod"
import { handler, parseBody, created, HttpError } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { createPost } from "@/modules/social/services/social-service"
import { iso } from "../../_lib/resources"
import { socialPostSchema } from "../../_lib/schemas"

/**
 * `scheduled_at` → Laravel's `nullable|date|after:now`. The shared schema keeps
 * it a free string, so an unparseable value used to reach Prisma as an Invalid
 * Date (500). Normalised to a UTC ISO string here.
 */
const scheduledAtSchema = socialPostSchema.extend({
  scheduled_at: z
    .string()
    .nullish()
    .transform((v) => (v == null || v.trim() === "" ? null : v))
    .refine((v) => v === null || !Number.isNaN(Date.parse(v)), {
      message: "The scheduled at field must be a valid date.",
    })
    .refine((v) => v === null || Number.isNaN(Date.parse(v)) || Date.parse(v) > Date.now(), {
      message: "The scheduled at field must be a date after now.",
    })
    .transform((v) => (v === null ? null : new Date(Date.parse(v)).toISOString())),
})

/**
 * POST /api/v1/social/posts — schedule or immediately publish a post
 * (SocialPostApiController@store). `createPost` enforces the plan limit
 * (`limit:social_posts_per_month,social_posts`); usage is metered once, by the
 * publisher, when the post actually goes out — never here.
 */
export const POST = handler(async (req) => {
  const { workspaceId } = await requireBearer(req, "social:write")
  guardDemo()

  const data = await parseBody(req, scheduledAtSchema)

  let post
  try {
    post = await createPost(workspaceId, {
      body: data.body,
      title: data.title ?? null,
      media_urls: data.media_urls ?? [],
      target_accounts: data.account_ids,
      scheduled_at: data.scheduled_at,
    })
  } catch (err) {
    // Laravel: 422 {error: 'One or more account_ids are invalid.'}
    if (err instanceof HttpError && err.status === 422 && err.extra?.errors) {
      const errors = err.extra.errors as Record<string, string[]>
      if (errors.target_accounts) {
        const message = "One or more account_ids are invalid."
        throw new HttpError(422, message, { error: message, errors: { account_ids: [message] } })
      }
    }
    throw err
  }

  return created({
    id: post.id,
    status: post.status,
    scheduled_at: iso(post.scheduled_at),
    created_at: iso(post.created_at),
  })
})

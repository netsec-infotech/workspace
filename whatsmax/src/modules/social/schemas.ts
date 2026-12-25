import { z } from "zod"

export const SOCIAL_NETWORKS = [
  "facebook",
  "instagram",
  "linkedin",
  "twitter",
  "youtube",
  "tiktok",
] as const

/**
 * Manual connect (SocialAccountController@manualConnect): the user pastes a
 * token from their own developer app; `page_id` is required for Meta networks.
 */
export const manualConnectSchema = z
  .object({
    network: z.enum(SOCIAL_NETWORKS),
    access_token: z.string().trim().min(1).max(2048),
    refresh_token: z.string().max(2048).optional().nullable(),
    page_id: z.string().trim().max(64).optional().nullable(),
  })
  .superRefine((v, ctx) => {
    if ((v.network === "facebook" || v.network === "instagram") && !v.page_id) {
      ctx.addIssue({ code: "custom", path: ["page_id"], message: "The page id field is required." })
    }
  })

const postBaseSchema = z.object({
  title: z.string().max(256).optional().nullable(),
  body: z.string().min(1).max(5000),
  media_urls: z.array(z.string().url().max(2048)).optional().default([]),
  target_accounts: z.array(z.coerce.number().int()).min(1),
  scheduled_at: z.string().datetime().optional().nullable(),
  timezone: z.string().max(64).optional().nullable(),
})

export const createPostSchema = postBaseSchema
export const updatePostSchema = postBaseSchema

// ── AI composer / planner / bulk ──────────────────────────────────────────────

export const aiGenerateSchema = z.object({
  prompt: z.string().min(1).max(500),
  network: z.string().max(32).optional().nullable(),
})

const isDate = (v: string) => !Number.isNaN(Date.parse(v))

/** Start of "today" (UTC) — Laravel's `after_or_equal:today`, with a day of TZ slack. */
function startOfTodayLenient(): number {
  const d = new Date()
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - 24 * 60 * 60 * 1000
}

export const aiPlanSchema = z
  .object({
    topic: z.string().min(1).max(500),
    campaign_goal: z.string().max(200).optional().nullable(),
    tone: z
      .enum(["professional", "casual", "humorous", "inspirational", "educational"])
      .optional()
      .nullable(),
    post_count: z.coerce.number().int().min(3).max(14).optional().nullable(),
    start_date: z.string().min(1).refine(isDate, "The start date is not a valid date."),
    end_date: z.string().min(1).refine(isDate, "The end date is not a valid date."),
    target_accounts: z.array(z.coerce.number().int()).min(1),
    timezone: z.string().max(64).optional().nullable(),
  })
  .superRefine((v, ctx) => {
    if (!isDate(v.start_date) || !isDate(v.end_date)) return
    if (Date.parse(v.start_date) < startOfTodayLenient()) {
      ctx.addIssue({
        code: "custom",
        path: ["start_date"],
        message: "The start date must be a date after or equal to today.",
      })
    }
    if (Date.parse(v.end_date) <= Date.parse(v.start_date)) {
      ctx.addIssue({
        code: "custom",
        path: ["end_date"],
        message: "The end date must be a date after start date.",
      })
    }
  })

const bulkPostSchema = z.object({
  title: z.string().max(256).optional().nullable(),
  body: z.string().min(1).max(5000),
  scheduled_at: z.string().datetime().optional().nullable(),
  timezone: z.string().max(64).optional().nullable(),
  target_accounts: z.array(z.coerce.number().int()).min(1),
  ai_prompt: z.string().max(1000).optional().nullable(),
})

export const bulkStoreSchema = z.object({
  posts: z.array(bulkPostSchema).min(1).max(14),
})

export type ManualConnectBody = z.infer<typeof manualConnectSchema>
export type CreatePostInput = z.infer<typeof createPostSchema>
export type UpdatePostInput = z.infer<typeof updatePostSchema>
export type AiGenerateInput = z.infer<typeof aiGenerateSchema>
export type AiPlanInput = z.infer<typeof aiPlanSchema>
export type BulkStoreInput = z.infer<typeof bulkStoreSchema>

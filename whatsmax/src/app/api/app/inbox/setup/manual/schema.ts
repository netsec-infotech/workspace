import { z } from "zod"

/**
 * Shared body for the manual Instagram / Messenger connect routes. Facebook Page
 * ids are numeric — rejecting anything else up front also keeps the value safe
 * to interpolate into Graph URLs.
 */
export const manualSocialSchema = z.object({
  page_id: z
    .string()
    .trim()
    .min(1, "Page ID is required.")
    .max(64)
    .regex(/^\d+$/, "Page ID must be numeric."),
  access_token: z.string().trim().min(1, "Access token is required.").max(1024),
})

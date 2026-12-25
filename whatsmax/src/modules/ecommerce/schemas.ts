import { z } from "zod"

/** Zod schemas for the ecommerce API routes. */

export const fulfillSchema = z.object({
  tracking_number: z.string().max(128).nullish(),
  tracking_url: z.string().url().max(512).nullish(),
})
export type FulfillInput = z.infer<typeof fulfillSchema>

export const productSearchSchema = z.object({
  q: z.string().max(255).optional(),
})

/** OAuth connect query params (per platform, all optional at the schema level). */
export const oauthConnectSchema = z.object({
  shop: z.string().max(255).optional(),
  store_url: z.string().max(512).optional(),
})

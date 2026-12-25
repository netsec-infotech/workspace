import { z } from "zod"

export const taxRateSchema = z.object({
  name: z.string().min(1).max(255),
  country: z.string().length(2),
  region: z.string().max(255).nullable().optional(),
  percentage: z.coerce.number().min(0).max(100),
  inclusive: z.boolean().default(false),
  enabled: z.boolean().default(true),
})

export type TaxRateInput = z.infer<typeof taxRateSchema>

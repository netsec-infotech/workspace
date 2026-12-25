import { z } from "zod"
import { TOKEN_ABILITIES, isAcceptedWebhookEvent } from "./constants"

/**
 * Create a personal access token — ApiTokenController@store:
 * `abilities.* in:<allow-list>`, `expires_at nullable|date|after:now`.
 * Empty abilities → full access (`*`).
 */
export const tokenCreateSchema = z.object({
  name: z.string().trim().min(1).max(255),
  abilities: z.array(z.enum(TOKEN_ABILITIES)).optional().default([]),
  expires_at: z
    .string()
    .nullish()
    .superRefine((value, ctx) => {
      if (!value) return
      const t = new Date(value).getTime()
      if (Number.isNaN(t)) {
        ctx.addIssue({ code: "custom", message: "The expires at field must be a valid date." })
      } else if (t <= Date.now()) {
        ctx.addIssue({ code: "custom", message: "The expires at field must be a date after now." })
      }
    }),
})
export type TokenCreateInput = z.infer<typeof tokenCreateSchema>

const webhookEvents = z
  .array(z.string().max(100))
  .nullish()
  .superRefine((events, ctx) => {
    ;(events ?? []).forEach((e, i) => {
      if (!isAcceptedWebhookEvent(e)) {
        ctx.addIssue({ code: "custom", path: [i], message: `The selected events.${i} is invalid.` })
      }
    })
  })
  .transform((events) => events ?? [])

/** Create / update a webhook endpoint (WebhookEndpointController@store/@update). */
export const webhookCreateSchema = z.object({
  url: z.string().url().max(500),
  description: z.string().max(255).optional().nullable(),
  events: webhookEvents,
  enabled: z.boolean().optional().default(true),
})
export type WebhookCreateInput = z.infer<typeof webhookCreateSchema>

export const webhookUpdateSchema = z.object({
  url: z.string().url().max(500),
  description: z.string().max(255).optional().nullable(),
  events: webhookEvents,
  enabled: z.boolean().optional().default(true),
})
export type WebhookUpdateInput = z.infer<typeof webhookUpdateSchema>

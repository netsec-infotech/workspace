import { z } from "zod"
import { isAcceptedWebhookEvent, isValidAbility } from "@/modules/developer/constants"

/** Zod schemas for the public /api/v1 surface, mirroring the Laravel form-request rules. */

const E164 = /^\+[1-9]\d{6,14}$/

export const meUpdateSchema = z.object({
  name: z.string().trim().min(1).max(255).optional(),
})

export const contactCreateSchema = z.object({
  phone_e164: z.string().regex(E164).nullish(),
  email: z.string().email().max(255).nullish(),
  first_name: z.string().max(100).nullish(),
  last_name: z.string().max(100).nullish(),
  country: z.string().length(2).nullish(),
  language: z.string().max(10).nullish(),
  opt_in_whatsapp: z.boolean().nullish(),
  opt_in_sms: z.boolean().nullish(),
  opt_in_email: z.boolean().nullish(),
  custom_fields: z.record(z.string(), z.string().max(1000)).nullish(),
  source: z.string().max(100).nullish(),
})

export const contactUpdateSchema = contactCreateSchema.partial()

export const segmentCreateSchema = z.object({
  name: z.string().min(1).max(200),
  type: z.enum(["static", "dynamic"]).optional(),
  rules: z.array(z.any()).nullish(),
})

const CHANNELS = ["whatsapp", "sms", "email"] as const

export const campaignCreateSchema = z.object({
  name: z.string().min(1).max(200),
  channel: z.enum(CHANNELS),
  audience_type: z.enum(["segment", "contact_list", "tag", "csv"]).optional(),
  audience_ref: z.string().nullish(),
  template_ref: z.record(z.string(), z.any()).nullish(),
  payload_json: z.record(z.string(), z.any()).nullish(),
  schedule_at: z.string().nullish(),
  timezone: z.string().max(64).nullish(),
})

export const campaignUpdateSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  channel: z.enum(CHANNELS).optional(),
  audience_type: z.enum(["segment", "contact_list", "tag", "csv"]).optional(),
  audience_ref: z.string().nullish(),
  template_ref: z.record(z.string(), z.any()).nullish(),
  payload_json: z.record(z.string(), z.any()).nullish(),
  schedule_at: z.string().nullish(),
  timezone: z.string().max(64).nullish(),
})

export const campaignLaunchSchema = z.object({
  schedule_at: z.string().nullish(),
})

export const messageSendSchema = z.object({
  contact_id: z.coerce.number().int(),
  channel: z.enum(CHANNELS),
  type: z.string().optional(),
  body: z.string().nullish(),
  template_name: z.string().nullish(),
  template_vars: z.record(z.string(), z.any()).nullish(),
})

/**
 * `events.*` — the shared catalogue from `@/modules/developer/constants`
 * (deliverable events + the legacy names Laravel's v1 API accepted).
 */
export const webhookCreateSchema = z.object({
  url: z.string().url().max(500),
  events: z
    .array(z.string())
    .nullish()
    .superRefine((events, ctx) => {
      ;(events ?? []).forEach((e, i) => {
        if (!isAcceptedWebhookEvent(e)) {
          ctx.addIssue({ code: "custom", path: [i], message: `The selected events.${i} is invalid.` })
        }
      })
    }),
  description: z.string().max(200).nullish(),
})

export const chatSchema = z.object({
  message: z.string().min(1).max(4000),
  contact_id: z.coerce.number().int().nullish(),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string() }))
    .nullish(),
})

export const kbCreateSchema = z.object({
  name: z.string().min(1).max(128),
  embedding_model: z.string().nullish(),
})

export const kbDocumentSchema = z.object({
  source_type: z.enum(["file", "url", "text", "sitemap", "faq"]),
  source_ref: z.string().max(512).nullish(),
  title: z.string().max(256).nullish(),
})

export const automationTriggerSchema = z.object({
  contact_id: z.coerce.number().int(),
})

export const socialPostSchema = z.object({
  body: z.string().min(1).max(5000),
  title: z.string().max(256).nullish(),
  media_urls: z.array(z.string()).nullish(),
  account_ids: z.array(z.coerce.number().int()).min(1),
  scheduled_at: z.string().nullish(),
})

/** TokenController@store: `abilities.* in:*,<ApiAbilities::all()>`, `expires_at date|after:now`. */
export const tokenStoreSchema = z.object({
  name: z.string().min(1).max(100),
  abilities: z
    .array(z.string())
    .nullish()
    .superRefine((abilities, ctx) => {
      ;(abilities ?? []).forEach((a, i) => {
        if (!isValidAbility(a)) {
          ctx.addIssue({ code: "custom", path: [i], message: `The selected abilities.${i} is invalid.` })
        }
      })
    }),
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

// ── Mobile ────────────────────────────────────────────────────────────────────

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  device_name: z.string().max(255).nullish(),
})

export const mobileReplySchema = z.object({
  body: z.string().max(4096).nullish(),
  type: z.enum(["text", "template", "image", "document", "video", "audio"]).nullish(),
  // Multipart clients may send `payload` as a JSON string or as `payload[key]` fields.
  payload: z.preprocess((v) => {
    if (typeof v === "string") {
      try {
        return JSON.parse(v)
      } catch {
        return v
      }
    }
    return v
  }, z.record(z.string(), z.any()).nullish()),
})

export const mobileStartSchema = z.object({
  contact_id: z.coerce.number().int(),
  channel_account_id: z.coerce.number().int(),
})

export const mobileAssignSchema = z.object({
  user_id: z.coerce.number().int().nullish(),
})

export const mobileStatusSchema = z.object({
  status: z.enum(["open", "pending", "resolved", "snoozed"]),
})

/** Laravel's `boolean` rule: true/false/1/0/"1"/"0" (form-encoded bodies send strings). */
const laravelBoolean = z.preprocess((v) => {
  if (v === 1 || v === "1" || v === "true") return true
  if (v === 0 || v === "0" || v === "false") return false
  return v
}, z.boolean())

export const mobileTypingSchema = z.object({
  is_typing: laravelBoolean,
})

export const mobileHandoverSchema = z.object({
  mode: z.enum(["human", "bot"]).optional(),
})

export const mobileNoteSchema = z.object({
  body: z.string().min(1).max(4096),
})

export const mobileLabelSchema = z.object({
  label_id: z.coerce.number().int(),
})

export const profileUpdateSchema = z.object({
  name: z.string().min(1).max(255).optional(),
})

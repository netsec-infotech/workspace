import { z } from "zod"
import { SMS_PROVIDERS } from "./services/sms-fields"

export const campaignSchema = z.object({
  name: z.string().min(1).max(128),
  channel: z.enum(["whatsapp", "sms", "email"]),
  audience_type: z.enum(["segment", "contact_list", "tag", "csv"]).default("segment"),
  audience_ref: z.string().max(256).optional().nullable(),
  whatsapp_phone_number_id: z.string().max(255).optional().nullable(),
  template_ref: z.unknown().optional(),
  payload_json: z.unknown().optional(),
  body_text: z.string().max(20000).optional(),
  subject: z.string().max(255).optional(),
  timezone: z.string().max(64).optional().nullable(),
  schedule_at: z.string().datetime().optional().nullable(),
})

/** Draft autosave — same fields, but `name`/`channel` are the only required ones. */
export const campaignDraftSchema = z.object({
  uuid: z.string().uuid().optional().nullable(),
  name: z.string().min(1).max(128),
  channel: z.enum(["whatsapp", "sms", "email"]),
  audience_type: z.enum(["segment", "contact_list", "tag", "csv"]).optional().nullable(),
  audience_ref: z.string().max(256).optional().nullable(),
  whatsapp_phone_number_id: z.string().max(255).optional().nullable(),
  template_ref: z.unknown().optional(),
  payload_json: z.unknown().optional(),
  timezone: z.string().max(64).optional().nullable(),
  schedule_at: z.string().datetime().optional().nullable(),
})

export const audiencePreviewSchema = z.object({
  channel: z.enum(["whatsapp", "sms", "email"]),
  audience_type: z.enum(["segment", "contact_list", "tag", "csv"]),
  audience_ref: z.string().max(256).optional().nullable(),
})

export const testSendSchema = z.object({
  phone_e164: z.string().max(32).optional().nullable(),
  email: z.string().email().max(255).optional().nullable(),
})

/**
 * Launch body. `schedule_at` present-but-blank ("" / null) means "send now";
 * absent means "keep the campaign's own schedule" — CampaignController::launch.
 */
export const launchSchema = z.object({
  schedule_at: z
    .union([z.string().datetime({ offset: true }), z.literal(""), z.null()])
    .optional(),
})

/**
 * PUT /api/app/sms-providers/{provider} — SmsProviderController::update rules.
 * `credentials` values may be blank / masked ("••••") to keep the stored value;
 * the merge happens in sms-fields.ts mergeCredentials().
 */
export const smsProviderUpdateSchema = z.object({
  sender_id: z.string().max(64).optional().nullable(),
  // Laravel names the flag `default`; `is_default` is kept for older callers.
  default: z.boolean().optional(),
  is_default: z.boolean().optional(),
  credentials: z.record(z.string(), z.string().max(512).nullable()).default({}),
})

/** Legacy POST body (provider in the payload) — same merge semantics. */
export const smsProviderSchema = smsProviderUpdateSchema.extend({
  provider: z.enum(SMS_PROVIDERS),
})

/**
 * EmailServerController rules. `password` is required on first save (store)
 * and optional afterwards (update: blank keeps the stored one) — the route
 * enforces the "required when no config exists" half.
 */
export const smtpSchema = z.object({
  host: z.string().min(1).max(255),
  port: z.coerce.number().int().min(1).max(65535),
  username: z.string().min(1).max(255),
  password: z.string().max(255).optional().nullable(),
  encryption: z.enum(["tls", "ssl", "none"]),
  from_email: z.string().email(),
  from_name: z.string().min(1).max(255),
  is_active: z.boolean().optional(),
})

export const smtpTestSchema = z.object({
  email: z.string().email(),
})

/** EmailAiController::generate */
export const emailAiGenerateSchema = z.object({
  prompt: z.string().min(1).max(1000),
  campaign_name: z.string().max(128).optional().nullable(),
  tone: z.enum(["professional", "friendly", "urgent", "informative"]).optional().nullable(),
})

/** EmailAiController::improveSubject */
export const emailAiImproveSubjectSchema = z.object({
  subject: z.string().min(1).max(300),
  body: z.string().max(8000).optional().nullable(),
})

/** GET /api/app/campaigns filters — CampaignController::index. */
export const campaignListQuerySchema = z.object({
  channel: z.enum(["whatsapp", "sms", "email"]).optional(),
  status: z.enum(["draft", "queued", "sending", "paused", "completed", "failed"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
})

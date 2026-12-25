import { z } from "zod"
import { HttpError } from "@/lib/api"

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------

const templateButtonSchema = z.object({
  type: z.enum(["QUICK_REPLY", "URL", "PHONE_NUMBER"]),
  text: z.string().min(1, "Button text is required.").max(25),
  url: z.string().max(2000).optional().nullable(),
  phone_number: z.string().max(20).optional().nullable(),
  example: z.array(z.string()).optional().nullable(),
})

const templateComponentSchema = z.object({
  type: z.enum(["HEADER", "BODY", "FOOTER", "BUTTONS"]),
  format: z.enum(["TEXT", "IMAGE", "VIDEO", "DOCUMENT"]).optional().nullable(),
  text: z.string().max(1024).optional().nullable(),
  example: z
    .object({
      header_text: z.array(z.string().max(60)).optional(),
      header_handle: z.array(z.string()).optional(),
      body_text: z.array(z.array(z.string())).optional(),
    })
    .optional()
    .nullable(),
  buttons: z.array(templateButtonSchema).max(10).optional().nullable(),
})

export type TemplateComponent = z.infer<typeof templateComponentSchema>

/** Structured template create payload (mirrors WhatsappTemplateController::templateRules). */
export const templateCreateSchema = z.object({
  phone_number_id: z.string().max(64).optional().nullable(),
  waba_id: z.string().max(64).optional().nullable(),
  name: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[a-z0-9_]+$/, "Name must be lowercase letters, numbers and underscores only."),
  language: z.string().min(1).max(8),
  category: z.enum(["MARKETING", "UTILITY", "AUTHENTICATION"]),
  components: z.array(templateComponentSchema).min(1),
})

/** Structured template edit payload — name + language are immutable on Meta. */
export const templateUpdateSchema = z.object({
  category: z.enum(["MARKETING", "UTILITY", "AUTHENTICATION"]),
  components: z.array(templateComponentSchema).min(1),
})

/** Backwards-compatible loose schema (legacy body_text form). */
export const templateSchema = z.object({
  name: z.string().min(1).max(128),
  language: z.string().max(8).default("en"),
  category: z.enum(["MARKETING", "UTILITY", "AUTHENTICATION"]).default("MARKETING"),
  waba_id: z.string().max(64).default(""),
  body_text: z.string().max(1024).optional(),
  components: z.unknown().optional(),
})

/**
 * Enforce WhatsApp component multiplicity: exactly one BODY, at most one
 * HEADER / FOOTER / BUTTONS block. Throws a ZodError-shaped Error on violation.
 */
export function assertComponentMultiplicity(components: TemplateComponent[]): void {
  const counts: Record<string, number> = {}
  for (const c of components) counts[c.type] = (counts[c.type] ?? 0) + 1
  if ((counts.BODY ?? 0) !== 1) {
    throw new HttpError(422, "Exactly one BODY component is required.")
  }
  for (const single of ["HEADER", "FOOTER", "BUTTONS"]) {
    if ((counts[single] ?? 0) > 1) {
      throw new HttpError(422, `Only one ${single} component is allowed.`)
    }
  }
}

/**
 * Transform validated components into the exact shape Meta's API expects,
 * stripping null/empty fields — port of WhatsappTemplateController::buildMetaPayload.
 */
export function buildMetaTemplatePayload(input: {
  name: string
  language: string
  category: string
  components: TemplateComponent[]
}): Record<string, unknown> {
  const out: Record<string, unknown>[] = []

  for (const comp of input.components) {
    if (comp.type === "BUTTONS") {
      const buttons: Record<string, unknown>[] = []
      for (const btn of comp.buttons ?? []) {
        const b: Record<string, unknown> = { type: btn.type, text: btn.text }
        if (btn.type === "URL") {
          b.url = btn.url ?? ""
          if (btn.example && btn.example.length) b.example = btn.example
        } else if (btn.type === "PHONE_NUMBER") {
          b.phone_number = btn.phone_number ?? ""
        }
        buttons.push(b)
      }
      if (buttons.length) out.push({ type: "BUTTONS", buttons })
      continue
    }

    const built: Record<string, unknown> = { type: comp.type }

    if (comp.type === "HEADER") {
      const format = comp.format ?? "TEXT"
      built.format = format
      if (format === "TEXT") {
        built.text = comp.text ?? ""
        const headerExamples = comp.example?.header_text ?? []
        if (headerExamples.length) built.example = { header_text: headerExamples }
      } else {
        const handles = comp.example?.header_handle ?? []
        if (handles.length) built.example = { header_handle: handles }
      }
    } else if (comp.type === "BODY") {
      built.text = comp.text ?? ""
      const bodyExamples = comp.example?.body_text ?? []
      if (bodyExamples.length) built.example = { body_text: bodyExamples }
    } else if (comp.type === "FOOTER") {
      built.text = comp.text ?? ""
    }

    out.push(built)
  }

  return {
    name: input.name,
    language: input.language,
    category: input.category,
    components: out,
  }
}

// ---------------------------------------------------------------------------
// Embedded signup / phone numbers
// ---------------------------------------------------------------------------

export const embeddedSignupSchema = z.object({
  code: z.string().min(1).max(2048),
  waba_id: z.string().min(1).max(64),
  phone_number_id: z.string().max(64).optional().nullable(),
})

export const changeDisplayNameSchema = z.object({
  name: z.string().min(1).max(100),
})

// ---------------------------------------------------------------------------
// Auto-replies (mirrors WhatsappAutoReplyController@store / @update)
// ---------------------------------------------------------------------------

/**
 * Business-hours window consumed by the auto-reply engine
 * (AutoReplyListener::isOutsideSchedule): ISO weekdays 1=Mon..7=Sun.
 */
export const autoReplyScheduleSchema = z.looseObject({
  days: z.array(z.number().int().min(1).max(7)).max(7).optional(),
  start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24h).").optional(),
  end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24h).").optional(),
  timezone: z.string().max(64).optional(),
})

const autoReplyFields = {
  trigger_type: z.enum(["keyword", "welcome", "away", "out_of_hours"]),
  match_mode: z.enum(["exact", "contains", "regex"]),
  keywords: z.array(z.string().max(255)).max(100).nullable(),
  schedule_json: autoReplyScheduleSchema.nullable(),
  response_kind: z.enum(["text", "template", "media", "flow"]),
  /** Free-form per response kind: {text} | {template_name, language, components?} | {media_type, media_id, caption}. */
  payload_json: z.record(z.string(), z.unknown()),
  /** Legacy shorthand for `payload_json: { text }`. */
  reply_text: z.string().max(4096),
  enabled: z.boolean(),
  priority: z.number().int().min(0),
}

/** True when `pattern` compiles — port of WhatsappAutoReply::isValidRegex. */
export function isValidAutoReplyRegex(pattern: string): boolean {
  if (pattern === "") return false
  try {
    new RegExp(pattern, "i")
    return true
  } catch {
    return false
  }
}

/** Reject any keyword that is an invalid pattern when match_mode is regex. */
function refineRegexKeywords(
  data: { match_mode?: string; keywords?: string[] | null },
  ctx: z.RefinementCtx
): void {
  if (data.match_mode !== "regex") return
  for (const kw of data.keywords ?? []) {
    if (!isValidAutoReplyRegex(kw)) {
      ctx.addIssue({
        code: "custom",
        path: ["keywords"],
        message: `Invalid regular expression pattern: ${kw}`,
      })
      return
    }
  }
}

export const autoReplySchema = z
  .object({
    trigger_type: autoReplyFields.trigger_type.default("keyword"),
    match_mode: autoReplyFields.match_mode.default("contains"),
    keywords: autoReplyFields.keywords.optional(),
    schedule_json: autoReplyFields.schedule_json.optional(),
    response_kind: autoReplyFields.response_kind.default("text"),
    payload_json: autoReplyFields.payload_json.optional(),
    reply_text: autoReplyFields.reply_text.optional(),
    enabled: autoReplyFields.enabled.default(true),
    priority: autoReplyFields.priority.default(0),
  })
  .superRefine((data, ctx) => {
    refineRegexKeywords(data, ctx)
    // Laravel: payload_json is `required|array`.
    if (data.payload_json === undefined && data.reply_text === undefined) {
      ctx.addIssue({ code: "custom", path: ["payload_json"], message: "The payload json field is required." })
    }
  })

/** Partial update — every rule is `sometimes`, so `{ enabled }` alone is valid. */
export const autoReplyUpdateSchema = z
  .object({
    trigger_type: autoReplyFields.trigger_type.optional(),
    match_mode: autoReplyFields.match_mode.optional(),
    keywords: autoReplyFields.keywords.optional(),
    schedule_json: autoReplyFields.schedule_json.optional(),
    response_kind: autoReplyFields.response_kind.optional(),
    payload_json: autoReplyFields.payload_json.optional(),
    reply_text: autoReplyFields.reply_text.optional(),
    enabled: autoReplyFields.enabled.optional(),
    priority: autoReplyFields.priority.optional(),
  })
  .superRefine(refineRegexKeywords)

// ---------------------------------------------------------------------------
// Click-to-chat widget (mirrors WhatsappWidgetController@store / @update)
// ---------------------------------------------------------------------------

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24h).")

const widgetDaySchema = z.looseObject({
  enabled: z.boolean().optional(),
  open: hhmm.optional(),
  close: hhmm.optional(),
})

/**
 * Shape consumed by the embed script's working-hours gate
 * (src/app/widget/[key]/route.ts): { enabled, timezone, schedule: { mon..sun } }.
 */
export const widgetWorkingHoursSchema = z.looseObject({
  enabled: z.boolean().optional(),
  timezone: z.string().max(64).optional(),
  schedule: z
    .partialRecord(z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]), widgetDaySchema)
    .optional(),
})

export const widgetSchema = z.object({
  name: z.string().max(128).optional().nullable(),
  phone_number_id: z.string().max(64).optional().nullable(),
  // Required: without it the embed renders a broken `wa.me/` link.
  display_phone: z
    .string({ error: "The display phone field is required." })
    .trim()
    .min(1, "The display phone field is required.")
    .max(32),
  prefilled_message: z.string().max(512).optional().nullable(),
  greeting_message: z.string().max(256).optional().nullable(),
  agent_name: z.string().max(64).optional().nullable(),
  agent_avatar_color: z.string().max(16).optional().nullable(),
  button_color: z.string().max(16).optional().nullable(),
  position: z.enum(["bottom_right", "bottom_left"]).default("bottom_right"),
  // `undefined` = key absent → left untouched on update (Laravel only writes
  // validated keys that were sent); `null`/[] clears.
  allowed_domains: z.array(z.string().max(255)).max(100).optional().nullable(),
  working_hours_json: widgetWorkingHoursSchema.optional().nullable(),
})

import { describe, it, expect } from "vitest"
import { isOutsideSchedule } from "@/modules/ai/services/auto-reply"
import {
  autoReplySchema,
  autoReplyUpdateSchema,
  isValidAutoReplyRegex,
  widgetSchema,
} from "@/modules/whatsapp/schemas"

/**
 * Auto-reply schedule matching (away / out_of_hours rules consult
 * schedule_json) and the request schemas that gate what can be stored —
 * ports of AutoReplyListener::isOutsideSchedule and
 * WhatsappAutoReplyController / WhatsappWidgetController validation.
 */

// Wednesday 2026-05-06 in UTC.
const at = (iso: string) => new Date(iso)
const schedule = { days: [1, 2, 3, 4, 5], start: "09:00", end: "18:00", timezone: "UTC" }

describe("auto-reply/isOutsideSchedule", () => {
  it("is inside during business hours on a working day", () => {
    expect(isOutsideSchedule(schedule, at("2026-05-06T10:00:00Z"))).toBe(false)
    expect(isOutsideSchedule(schedule, at("2026-05-06T09:00:00Z"))).toBe(false)
  })

  it("is outside before opening, at/after closing and on a non-working day", () => {
    expect(isOutsideSchedule(schedule, at("2026-05-06T08:59:00Z"))).toBe(true)
    expect(isOutsideSchedule(schedule, at("2026-05-06T18:00:00Z"))).toBe(true)
    expect(isOutsideSchedule(schedule, at("2026-05-09T12:00:00Z"))).toBe(true) // Saturday
    expect(isOutsideSchedule({ ...schedule, days: [6, 7] }, at("2026-05-09T12:00:00Z"))).toBe(false)
  })

  it("evaluates in the rule's timezone", () => {
    // 08:30 UTC is 10:30 in Europe/Athens (UTC+3 in May) → inside.
    expect(isOutsideSchedule({ ...schedule, timezone: "Europe/Athens" }, at("2026-05-06T06:30:00Z"))).toBe(false)
    expect(isOutsideSchedule({ ...schedule, timezone: "Europe/Athens" }, at("2026-05-06T15:30:00Z"))).toBe(true)
  })

  it("never matches without a schedule (a rule with no hours cannot fire)", () => {
    expect(isOutsideSchedule(null, at("2026-05-09T03:00:00Z"))).toBe(false)
    expect(isOutsideSchedule([] as never, at("2026-05-09T03:00:00Z"))).toBe(false)
  })

  it("defaults to Mon–Fri 09:00–18:00 UTC when fields are missing", () => {
    expect(isOutsideSchedule({}, at("2026-05-06T12:00:00Z"))).toBe(false)
    expect(isOutsideSchedule({}, at("2026-05-06T20:00:00Z"))).toBe(true)
  })
})

describe("whatsapp/autoReplySchema", () => {
  it("stores arbitrary payload_json per response kind and the schedule", () => {
    const parsed = autoReplySchema.parse({
      trigger_type: "out_of_hours",
      match_mode: "contains",
      response_kind: "template",
      payload_json: { template_name: "closed_notice", language: "en" },
      schedule_json: { days: [1, 2], start: "08:00", end: "17:30", timezone: "Asia/Dhaka" },
    })
    expect(parsed.payload_json).toEqual({ template_name: "closed_notice", language: "en" })
    expect(parsed.schedule_json?.days).toEqual([1, 2])
  })

  it("still accepts the legacy reply_text shorthand and applies defaults", () => {
    const parsed = autoReplySchema.parse({ reply_text: "hi" })
    expect(parsed.trigger_type).toBe("keyword")
    expect(parsed.match_mode).toBe("contains")
    expect(parsed.enabled).toBe(true)
    expect(parsed.priority).toBe(0)
  })

  it("requires a payload (payload_json or reply_text)", () => {
    expect(autoReplySchema.safeParse({ trigger_type: "welcome" }).success).toBe(false)
  })

  it("rejects invalid regex keywords only in regex mode", () => {
    expect(isValidAutoReplyRegex("^hi(")).toBe(false)
    expect(isValidAutoReplyRegex("")).toBe(false)
    expect(isValidAutoReplyRegex("^(hi|hello)$")).toBe(true)
    const bad = autoReplySchema.safeParse({ match_mode: "regex", keywords: ["^hi("], reply_text: "x" })
    expect(bad.success).toBe(false)
    expect(JSON.stringify(bad.error?.issues)).toContain("Invalid regular expression pattern: ^hi(")
    expect(autoReplySchema.safeParse({ match_mode: "contains", keywords: ["^hi("], reply_text: "x" }).success).toBe(true)
  })

  it("rejects a negative priority and a malformed schedule time", () => {
    expect(autoReplySchema.safeParse({ reply_text: "x", priority: -1 }).success).toBe(false)
    expect(
      autoReplySchema.safeParse({ reply_text: "x", schedule_json: { start: "9am" } }).success
    ).toBe(false)
  })

  it("update schema is partial — `{ enabled }` alone is valid", () => {
    const parsed = autoReplyUpdateSchema.parse({ enabled: false })
    expect(parsed).toEqual({ enabled: false })
    expect(parsed.payload_json).toBeUndefined()
  })
})

describe("whatsapp/widgetSchema", () => {
  const base = { display_phone: "+15551230000" }

  it("requires display_phone", () => {
    expect(widgetSchema.safeParse({ name: "x" }).success).toBe(false)
    expect(widgetSchema.safeParse({ display_phone: "  " }).success).toBe(false)
    expect(widgetSchema.safeParse(base).success).toBe(true)
  })

  it("leaves allowed_domains / working_hours_json undefined when absent (untouched on update)", () => {
    const parsed = widgetSchema.parse(base)
    expect(parsed.allowed_domains).toBeUndefined()
    expect(parsed.working_hours_json).toBeUndefined()
    expect(parsed.position).toBe("bottom_right")
  })

  it("accepts the embed's working-hours shape and rejects a bad time", () => {
    const ok = widgetSchema.safeParse({
      ...base,
      working_hours_json: {
        enabled: true,
        timezone: "UTC",
        schedule: { mon: { enabled: true, open: "09:00", close: "17:00" }, sun: { enabled: false } },
      },
    })
    expect(ok.success).toBe(true)
    const bad = widgetSchema.safeParse({
      ...base,
      working_hours_json: { schedule: { mon: { open: "nine" } } },
    })
    expect(bad.success).toBe(false)
  })

  it("enforces the Laravel max lengths", () => {
    expect(widgetSchema.safeParse({ ...base, greeting_message: "g".repeat(257) }).success).toBe(false)
    expect(widgetSchema.safeParse({ ...base, prefilled_message: "p".repeat(513) }).success).toBe(false)
  })
})

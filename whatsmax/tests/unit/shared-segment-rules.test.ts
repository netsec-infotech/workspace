import { describe, it, expect } from "vitest"
import {
  buildDynamicWhere,
  validateSegmentRules,
  segmentRuleError,
} from "@/modules/shared/services/segment-service"

/**
 * Dynamic segment rules decide who a campaign goes to. Laravel hands the raw
 * value to MySQL (so "1" means true); Prisma is typed, so the port must coerce
 * booleans/dates itself and reject un-evaluable rules up-front instead of
 * throwing a 500 at campaign time.
 */
describe("boolean coercion", () => {
  it.each(["1", "yes", "on", "true", "TRUE", 1, true])("treats %s as true", (v) => {
    const where = buildDynamicWhere(7, {
      combinator: "AND",
      conditions: [{ field: "opt_in_whatsapp", operator: "=", value: v }],
    })
    expect(where).toEqual({ workspace_id: 7, deleted_at: null, AND: [{ opt_in_whatsapp: true }] })
  })
  it.each(["0", "no", "off", "false", "", 0, false])("treats %s as false", (v) => {
    const where = buildDynamicWhere(7, {
      conditions: [{ field: "opt_in_sms", operator: "!=", value: v }],
    })
    expect(where.AND).toEqual([{ opt_in_sms: { not: false } }])
  })
})

describe("validation", () => {
  it("rejects like/not_like on boolean and date fields", () => {
    expect(segmentRuleError({ field: "opt_in_email", operator: "like", value: "y" })).toMatch(/yes\/no/)
    expect(segmentRuleError({ field: "created_at", operator: "not_like", value: "2024" })).toMatch(/date/)
  })
  it("rejects comparison against an unparsable date", () => {
    expect(segmentRuleError({ field: "last_seen_at", operator: ">", value: "yesterday-ish" })).toMatch(
      /valid date/
    )
    expect(segmentRuleError({ field: "last_seen_at", operator: ">", value: "2026-01-01" })).toBeNull()
  })
  it("allows null checks everywhere and ignores unknown fields like Laravel", () => {
    expect(segmentRuleError({ field: "opt_in_sms", operator: "is_null" })).toBeNull()
    expect(segmentRuleError({ field: "shoe_size", operator: "like", value: "x" })).toBeNull()
  })
  it("reports every broken condition with its index", () => {
    const errors = validateSegmentRules({
      conditions: [
        { field: "country", operator: "=", value: "US" },
        { field: "opt_in_sms", operator: "<", value: "1" },
        { field: "created_at", operator: ">=", value: "not a date" },
      ],
    })
    expect(errors).toHaveLength(2)
    expect(errors[0]).toMatch(/^Condition 2:/)
    expect(errors[1]).toMatch(/^Condition 3:/)
  })
})

describe("where building", () => {
  it("wraps OR rules inside the workspace scope", () => {
    const where = buildDynamicWhere(3, {
      combinator: "OR",
      conditions: [
        { field: "country", operator: "=", value: "US" },
        { field: "language", operator: "like", value: "en" },
      ],
    })
    expect(where).toEqual({
      workspace_id: 3,
      deleted_at: null,
      OR: [{ country: "US" }, { language: { contains: "en" } }],
    })
  })
  it("turns date rules into Date instances and skips un-evaluable stored rules", () => {
    const where = buildDynamicWhere(3, {
      conditions: [
        { field: "created_at", operator: ">=", value: "2026-01-01T00:00:00.000Z" },
        { field: "created_at", operator: "like", value: "2026" },
        { field: "opt_in_email", operator: "like", value: "1" },
      ],
    })
    expect(where.AND).toEqual([{ created_at: { gte: new Date("2026-01-01T00:00:00.000Z") } }])
  })
  it("stringifies numeric values for string columns", () => {
    const where = buildDynamicWhere(3, {
      conditions: [{ field: "country", operator: "=", value: 44 }],
    })
    expect(where.AND).toEqual([{ country: "44" }])
  })
})

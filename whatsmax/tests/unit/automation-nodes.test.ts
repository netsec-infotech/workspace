import { describe, it, expect } from "vitest"
import type { Contact } from "@prisma/client"
import {
  renderTokens,
  evaluateCondition,
  toList,
  parseRows,
  parseSteps,
  edgeSource,
  edgeTarget,
  edgeHandle,
} from "@/modules/automation/services/node-executors"

/**
 * Automation node primitives: token rendering, condition branching and the
 * lenient parsers that accept either the visual builder's arrays or the
 * textarea's newline-separated strings.
 *
 * A condition that silently evaluates false sends the whole workflow down the
 * wrong branch with no error to show for it, so the operators get full coverage.
 */

const contact = {
  id: 1,
  workspace_id: 1,
  first_name: "Ada",
  last_name: "Lovelace",
  email: "ada@example.com",
  phone_e164: "+15551230001",
  country: "GB",
  language: "en",
  custom_fields: { plan: "gold", tier: 5 },
} as unknown as Contact

describe("automation/renderTokens", () => {
  it("renders contact fields", () => {
    expect(renderTokens("Hi {{contact.first_name}}", contact, {})).toBe("Hi Ada")
    expect(renderTokens("{{contact.email}}", contact, {})).toBe("ada@example.com")
    expect(renderTokens("{{contact.country}}", contact, {})).toBe("GB")
  })

  it("falls back to custom_fields for unknown keys", () => {
    expect(renderTokens("{{contact.plan}}", contact, {})).toBe("gold")
    expect(renderTokens("{{contact.tier}}", contact, {})).toBe("5")
    expect(renderTokens("[{{contact.nope}}]", contact, {})).toBe("[]")
  })

  it("renders context values", () => {
    expect(renderTokens("Order {{context.order_id}}", contact, { order_id: 42 })).toBe("Order 42")
    expect(renderTokens("[{{context.missing}}]", contact, {})).toBe("[]")
  })

  it("leaves contact tokens untouched when there is no contact", () => {
    expect(renderTokens("{{contact.first_name}}", null, {})).toBe("{{contact.first_name}}")
  })

  it("handles a null or non-string template", () => {
    expect(renderTokens(null as unknown as string, contact, {})).toBe("")
    expect(renderTokens("", contact, {})).toBe("")
  })
})

describe("automation/evaluateCondition", () => {
  const ctx = { message_body: "I want a REFUND please", order_total: 120 }

  it("equals / not_equals on a contact field", async () => {
    await expect(
      evaluateCondition({ field: "contact.country", operator: "equals", value: "GB" }, contact, ctx)
    ).resolves.toBe(true)
    await expect(
      evaluateCondition({ field: "contact.country", operator: "equals", value: "US" }, contact, ctx)
    ).resolves.toBe(false)
    await expect(
      evaluateCondition({ field: "contact.country", operator: "not_equals", value: "US" }, contact, ctx)
    ).resolves.toBe(true)
  })

  it("matches on the full name", async () => {
    await expect(
      evaluateCondition({ field: "contact.name", operator: "equals", value: "Ada Lovelace" }, contact, ctx)
    ).resolves.toBe(true)
  })

  it("contains / not_contains on the inbound message body", async () => {
    await expect(
      evaluateCondition({ field: "message.body", operator: "contains", value: "REFUND" }, contact, ctx)
    ).resolves.toBe(true)
    await expect(
      evaluateCondition({ field: "message.body", operator: "contains", value: "refund" }, contact, ctx)
    ).resolves.toBe(false)
    await expect(
      evaluateCondition({ field: "message.body", operator: "not_contains", value: "invoice" }, contact, ctx)
    ).resolves.toBe(true)
  })

  it("exists / not_exists treat empty string as absent", async () => {
    await expect(
      evaluateCondition({ field: "contact.email", operator: "exists" }, contact, ctx)
    ).resolves.toBe(true)
    await expect(
      evaluateCondition({ field: "contact.nope", operator: "exists" }, contact, ctx)
    ).resolves.toBe(false)
    await expect(
      evaluateCondition({ field: "contact.nope", operator: "not_exists" }, contact, ctx)
    ).resolves.toBe(true)
  })

  it("gt / lt compare numerically, not lexically", async () => {
    await expect(
      evaluateCondition({ field: "context.order_total", operator: "gt", value: 90 }, contact, ctx)
    ).resolves.toBe(true)
    // "120" < "90" as strings; must be false as numbers.
    await expect(
      evaluateCondition({ field: "context.order_total", operator: "lt", value: 90 }, contact, ctx)
    ).resolves.toBe(false)
  })

  it("returns false for an unknown operator instead of throwing", async () => {
    await expect(
      evaluateCondition({ field: "contact.country", operator: "regex", value: "G.*" }, contact, ctx)
    ).resolves.toBe(false)
  })

  it("combines a group with match: all (AND)", async () => {
    const data = {
      match: "all",
      conditions: [
        { field: "contact.country", operator: "equals", value: "GB" },
        { field: "contact.language", operator: "equals", value: "en" },
      ],
    }
    await expect(evaluateCondition(data, contact, ctx)).resolves.toBe(true)

    const failing = {
      match: "all",
      conditions: [
        { field: "contact.country", operator: "equals", value: "GB" },
        { field: "contact.language", operator: "equals", value: "fr" },
      ],
    }
    await expect(evaluateCondition(failing, contact, ctx)).resolves.toBe(false)
  })

  it("combines a group with match: any (OR)", async () => {
    const data = {
      match: "any",
      conditions: [
        { field: "contact.country", operator: "equals", value: "US" },
        { field: "contact.language", operator: "equals", value: "en" },
      ],
    }
    await expect(evaluateCondition(data, contact, ctx)).resolves.toBe(true)
  })

  it("accepts `logic` as an alias for `match`", async () => {
    const data = {
      logic: "or",
      conditions: [
        { field: "contact.country", operator: "equals", value: "US" },
        { field: "contact.country", operator: "equals", value: "GB" },
      ],
    }
    await expect(evaluateCondition(data, contact, ctx)).resolves.toBe(true)
  })

  it("defaults an empty group to the single-condition form", async () => {
    await expect(
      evaluateCondition(
        { conditions: [], field: "contact.country", operator: "equals", value: "GB" },
        contact,
        ctx
      )
    ).resolves.toBe(true)
  })

  it("evaluates safely with no contact at all", async () => {
    await expect(
      evaluateCondition({ field: "contact.country", operator: "equals", value: "GB" }, null, ctx)
    ).resolves.toBe(false)
    await expect(
      evaluateCondition({ field: "contact.country", operator: "not_exists" }, null, ctx)
    ).resolves.toBe(true)
  })
})

describe("automation/toList", () => {
  it("accepts an array", () => {
    expect(toList([" a ", "b", ""])).toEqual(["a", "b"])
  })

  it("splits a string on commas and newlines", () => {
    expect(toList("a, b\nc\r\nd")).toEqual(["a", "b", "c", "d"])
  })

  it("returns an empty list for empty or non-string input", () => {
    expect(toList("")).toEqual([])
    expect(toList(null)).toEqual([])
    expect(toList(undefined)).toEqual([])
    expect(toList(42)).toEqual([])
  })
})

describe("automation/parseRows", () => {
  it("parses an array of objects, skipping untitled rows", () => {
    expect(parseRows([{ title: " Gold ", description: " best " }, { title: "" }, { description: "x" }])).toEqual([
      { title: "Gold", description: "best" },
    ])
  })

  it("parses an array of bare strings", () => {
    expect(parseRows(["One", " ", "Two"])).toEqual([
      { title: "One", description: "" },
      { title: "Two", description: "" },
    ])
  })

  it("parses the pipe-separated textarea form", () => {
    expect(parseRows("Gold | Best plan\nSilver\n\n  ")).toEqual([
      { title: "Gold", description: "Best plan" },
      { title: "Silver", description: "" },
    ])
  })

  it("returns an empty array for unusable input", () => {
    expect(parseRows(null)).toEqual([])
    expect(parseRows(42)).toEqual([])
  })
})

describe("automation/parseSteps", () => {
  it("keeps text steps with a body and drops empty ones", () => {
    expect(parseSteps([{ kind: "text", body: "hi" }, { kind: "text", body: "  " }])).toEqual([
      { kind: "text", body: "hi" },
    ])
  })

  it("promotes bare strings to text steps", () => {
    expect(parseSteps(["hello", "  "])).toEqual([{ kind: "text", body: "hello" }])
  })

  it("requires a link on a media step", () => {
    expect(parseSteps([{ kind: "media", media_type: "image" }])).toEqual([])
  })

  it("defaults an unknown media type to image", () => {
    expect(parseSteps([{ kind: "media", media_type: "hologram", link: "https://x.test/a" }])).toEqual([
      { kind: "media", media_type: "image", link: "https://x.test/a", caption: null },
    ])
  })

  it("preserves a valid media type and caption", () => {
    expect(
      parseSteps([{ kind: "media", media_type: "video", link: "https://x.test/v", caption: "watch" }])
    ).toEqual([{ kind: "media", media_type: "video", link: "https://x.test/v", caption: "watch" }])
  })
})

describe("automation/edge accessors", () => {
  it("reads both the camelCase and snake_case edge shapes", () => {
    expect(edgeSource({ source: "a" })).toBe("a")
    expect(edgeSource({ from: "a" })).toBe("a")
    expect(edgeTarget({ target: "b" })).toBe("b")
    expect(edgeTarget({ to: "b" })).toBe("b")
    expect(edgeHandle({ sourceHandle: "true" })).toBe("true")
    expect(edgeHandle({ branch: "false" })).toBe("false")
  })

  it("returns null when the edge has no usable endpoint", () => {
    expect(edgeSource({})).toBeNull()
    expect(edgeTarget({})).toBeNull()
    expect(edgeHandle({})).toBeNull()
  })
})

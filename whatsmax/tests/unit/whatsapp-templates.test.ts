import { describe, it, expect } from "vitest"
import {
  templateCreateSchema,
  assertComponentMultiplicity,
  buildMetaTemplatePayload,
  type TemplateComponent,
} from "@/modules/whatsapp/schemas"
import { HttpError } from "@/lib/api"

/**
 * Template submission is one-shot: Meta rejects a malformed payload and the
 * tenant waits days for another review cycle. The builder and the multiplicity
 * rules therefore get exhaustive cases.
 */

const body = (text = "Hello {{1}}"): TemplateComponent => ({
  type: "BODY",
  text,
  format: null,
  example: null,
  buttons: null,
})

describe("whatsapp/templateCreateSchema", () => {
  const valid = {
    name: "order_update",
    language: "en_US",
    category: "UTILITY" as const,
    components: [{ type: "BODY" as const, text: "Your order shipped." }],
  }

  it("accepts a well-formed template", () => {
    expect(templateCreateSchema.parse(valid).name).toBe("order_update")
  })

  it("rejects a name with uppercase, spaces or punctuation (Meta's rule)", () => {
    for (const name of ["Order_Update", "order update", "order-update", "order.update"]) {
      expect(() => templateCreateSchema.parse({ ...valid, name }), name).toThrow()
    }
  })

  it("accepts lowercase, digits and underscores", () => {
    expect(templateCreateSchema.parse({ ...valid, name: "order_update_2" }).name).toBe(
      "order_update_2"
    )
  })

  it("rejects an unknown category", () => {
    expect(() => templateCreateSchema.parse({ ...valid, category: "PROMO" })).toThrow()
  })

  it("requires at least one component", () => {
    expect(() => templateCreateSchema.parse({ ...valid, components: [] })).toThrow()
  })

  it("caps button text at Meta's 25 characters", () => {
    const withButtons = {
      ...valid,
      components: [
        valid.components[0],
        { type: "BUTTONS" as const, buttons: [{ type: "QUICK_REPLY" as const, text: "x".repeat(26) }] },
      ],
    }
    expect(() => templateCreateSchema.parse(withButtons)).toThrow()
  })
})

describe("whatsapp/assertComponentMultiplicity", () => {
  it("accepts exactly one BODY", () => {
    expect(() => assertComponentMultiplicity([body()])).not.toThrow()
  })

  it("rejects zero BODY components", () => {
    expect(() => assertComponentMultiplicity([{ type: "FOOTER", text: "bye" } as TemplateComponent])).toThrow(
      HttpError
    )
  })

  it("rejects two BODY components", () => {
    expect(() => assertComponentMultiplicity([body("a"), body("b")])).toThrow(/one BODY/)
  })

  it("rejects duplicate HEADER, FOOTER or BUTTONS blocks", () => {
    for (const type of ["HEADER", "FOOTER", "BUTTONS"] as const) {
      const components = [body(), { type }, { type }] as TemplateComponent[]
      expect(() => assertComponentMultiplicity(components), type).toThrow(
        new RegExp(`one ${type}`)
      )
    }
  })

  it("throws a 422, not a 500", () => {
    try {
      assertComponentMultiplicity([body("a"), body("b")])
      expect.unreachable("should have thrown")
    } catch (err) {
      expect(err).toBeInstanceOf(HttpError)
      expect((err as HttpError).status).toBe(422)
    }
  })

  it("accepts a full HEADER + BODY + FOOTER + BUTTONS template", () => {
    const components = [
      { type: "HEADER", format: "TEXT", text: "Hi" },
      body(),
      { type: "FOOTER", text: "Reply STOP to opt out" },
      { type: "BUTTONS", buttons: [{ type: "QUICK_REPLY", text: "Yes" }] },
    ] as TemplateComponent[]
    expect(() => assertComponentMultiplicity(components)).not.toThrow()
  })
})

describe("whatsapp/buildMetaTemplatePayload", () => {
  const base = { name: "t", language: "en", category: "UTILITY" }

  it("carries name, language and category through", () => {
    const out = buildMetaTemplatePayload({ ...base, components: [body()] })
    expect(out).toMatchObject({ name: "t", language: "en", category: "UTILITY" })
  })

  it("emits a BODY with its text and drops the null fields", () => {
    const out = buildMetaTemplatePayload({ ...base, components: [body("Hi")] })
    const components = out.components as Record<string, unknown>[]
    expect(components).toEqual([{ type: "BODY", text: "Hi" }])
    expect(components[0]).not.toHaveProperty("format")
    expect(components[0]).not.toHaveProperty("buttons")
  })

  it("includes body_text examples only when present", () => {
    const withExample = buildMetaTemplatePayload({
      ...base,
      components: [{ ...body(), example: { body_text: [["Ada"]] } }],
    })
    expect((withExample.components as Record<string, unknown>[])[0].example).toEqual({
      body_text: [["Ada"]],
    })

    const without = buildMetaTemplatePayload({
      ...base,
      components: [{ ...body(), example: { body_text: [] } }],
    })
    expect((without.components as Record<string, unknown>[])[0]).not.toHaveProperty("example")
  })

  it("defaults a HEADER without a format to TEXT", () => {
    const out = buildMetaTemplatePayload({
      ...base,
      components: [{ type: "HEADER", text: "Title" } as TemplateComponent, body()],
    })
    expect((out.components as Record<string, unknown>[])[0]).toMatchObject({
      type: "HEADER",
      format: "TEXT",
      text: "Title",
    })
  })

  it("uses header_handle for a media HEADER and never emits header text", () => {
    const out = buildMetaTemplatePayload({
      ...base,
      components: [
        {
          type: "HEADER",
          format: "IMAGE",
          text: "ignored",
          example: { header_handle: ["4::abc"] },
        } as TemplateComponent,
        body(),
      ],
    })
    const header = (out.components as Record<string, unknown>[])[0]
    expect(header).toMatchObject({ type: "HEADER", format: "IMAGE" })
    expect(header).not.toHaveProperty("text")
    expect(header.example).toEqual({ header_handle: ["4::abc"] })
  })

  it("builds QUICK_REPLY buttons with only type and text", () => {
    const out = buildMetaTemplatePayload({
      ...base,
      components: [
        body(),
        {
          type: "BUTTONS",
          buttons: [{ type: "QUICK_REPLY", text: "Yes", url: "https://leak.example", phone_number: "+1" }],
        } as TemplateComponent,
      ],
    })
    const buttons = (out.components as Record<string, unknown>[])[1].buttons as Record<string, unknown>[]
    expect(buttons[0]).toEqual({ type: "QUICK_REPLY", text: "Yes" })
  })

  it("builds URL buttons with the url and its example", () => {
    const out = buildMetaTemplatePayload({
      ...base,
      components: [
        body(),
        {
          type: "BUTTONS",
          buttons: [
            { type: "URL", text: "Track", url: "https://x.test/{{1}}", example: ["https://x.test/1"] },
          ],
        } as TemplateComponent,
      ],
    })
    const buttons = (out.components as Record<string, unknown>[])[1].buttons as Record<string, unknown>[]
    expect(buttons[0]).toEqual({
      type: "URL",
      text: "Track",
      url: "https://x.test/{{1}}",
      example: ["https://x.test/1"],
    })
  })

  it("builds PHONE_NUMBER buttons with the number", () => {
    const out = buildMetaTemplatePayload({
      ...base,
      components: [
        body(),
        {
          type: "BUTTONS",
          buttons: [{ type: "PHONE_NUMBER", text: "Call", phone_number: "+15551234567" }],
        } as TemplateComponent,
      ],
    })
    const buttons = (out.components as Record<string, unknown>[])[1].buttons as Record<string, unknown>[]
    expect(buttons[0]).toEqual({ type: "PHONE_NUMBER", text: "Call", phone_number: "+15551234567" })
  })

  it("omits an empty BUTTONS block entirely", () => {
    const out = buildMetaTemplatePayload({
      ...base,
      components: [body(), { type: "BUTTONS", buttons: [] } as TemplateComponent],
    })
    const types = (out.components as Record<string, unknown>[]).map((c) => c.type)
    expect(types).toEqual(["BODY"])
  })

  it("preserves component order", () => {
    const out = buildMetaTemplatePayload({
      ...base,
      components: [
        { type: "HEADER", format: "TEXT", text: "H" } as TemplateComponent,
        body(),
        { type: "FOOTER", text: "F" } as TemplateComponent,
      ],
    })
    expect((out.components as Record<string, unknown>[]).map((c) => c.type)).toEqual([
      "HEADER",
      "BODY",
      "FOOTER",
    ])
  })
})

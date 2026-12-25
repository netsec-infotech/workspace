import { describe, it, expect } from "vitest"
import {
  renderText,
  renderTemplateComponents,
  availableContactTokens,
  type PersonalizerContact,
} from "@/modules/broadcasting/services/personalizer"

/**
 * Personalization runs once per recipient on every broadcast. A token that
 * fails to substitute ships literal "{{contact.first_name}}" to thousands of
 * customers; one that substitutes the wrong field ships someone else's data.
 */

const ada: PersonalizerContact = {
  first_name: "Ada",
  last_name: "Lovelace",
  email: "ada@example.com",
  phone_e164: "+15551230001",
  country: "GB",
  language: "en",
  custom_fields: { plan: "gold", seats: 3, empty: null },
}

describe("broadcasting/renderText", () => {
  it("returns the template untouched when it has no tokens", () => {
    expect(renderText("Plain text", ada)).toBe("Plain text")
    expect(renderText("", ada)).toBe("")
  })

  it("substitutes simple contact fields", () => {
    expect(renderText("Hi {{contact.first_name}}!", ada)).toBe("Hi Ada!")
    expect(renderText("{{contact.email}}", ada)).toBe("ada@example.com")
    expect(renderText("{{contact.phone_e164}}", ada)).toBe("+15551230001")
    expect(renderText("{{contact.country}}/{{contact.language}}", ada)).toBe("GB/en")
  })

  it("supports the {{contact.name}} full-name shorthand", () => {
    expect(renderText("Dear {{contact.name}},", ada)).toBe("Dear Ada Lovelace,")
  })

  it("trims the full name when one part is missing", () => {
    expect(renderText("{{contact.name}}", { first_name: "Ada", last_name: null })).toBe("Ada")
    expect(renderText("{{contact.name}}", { first_name: null, last_name: "Lovelace" })).toBe(
      "Lovelace"
    )
    expect(renderText("{{contact.name}}", {})).toBe("")
  })

  it("substitutes custom fields, coercing non-strings", () => {
    expect(renderText("{{contact.custom.plan}}", ada)).toBe("gold")
    expect(renderText("{{contact.custom.seats}}", ada)).toBe("3")
  })

  it("renders a missing or null field as an empty string, never as the raw token", () => {
    const out = renderText("[{{contact.first_name}}][{{contact.custom.nope}}][{{contact.custom.empty}}]", {
      custom_fields: { empty: null },
    })
    expect(out).toBe("[][][]")
    expect(out).not.toContain("{{")
  })

  it("tolerates whitespace inside the braces", () => {
    expect(renderText("Hi {{ contact.first_name }}", ada)).toBe("Hi Ada")
    expect(renderText("{{  contact.custom.plan  }}", ada)).toBe("gold")
  })

  it("substitutes runtime context tokens", () => {
    const out = renderText("Unsubscribe: {{context.unsubscribe_url}}", ada, {
      unsubscribe_url: "https://x.test/u/abc",
    })
    expect(out).toBe("Unsubscribe: https://x.test/u/abc")
  })

  it("blanks a context token that was not supplied", () => {
    expect(renderText("[{{context.missing}}]", ada, { other: "x" })).toBe("[]")
  })

  it("replaces every occurrence, not just the first", () => {
    expect(renderText("{{contact.first_name}} {{contact.first_name}}", ada)).toBe("Ada Ada")
  })

  it("leaves unknown namespaces alone rather than corrupting them", () => {
    expect(renderText("{{order.total}}", ada)).toBe("{{order.total}}")
  })

  it("does not expand a token whose value itself looks like a token", () => {
    const sneaky: PersonalizerContact = { first_name: "{{contact.email}}", email: "secret@x.test" }
    expect(renderText("{{contact.first_name}}", sneaky)).toBe("{{contact.email}}")
  })

  it("handles a custom_fields value that is not an object", () => {
    expect(renderText("[{{contact.custom.plan}}]", { custom_fields: "not-an-object" })).toBe("[]")
    expect(renderText("[{{contact.custom.plan}}]", { custom_fields: ["a"] })).toBe("[]")
    expect(renderText("[{{contact.custom.plan}}]", {})).toBe("[]")
  })
})

describe("broadcasting/renderTemplateComponents", () => {
  it("returns an empty array for a non-array input", () => {
    expect(renderTemplateComponents(null as unknown as unknown[], ada)).toEqual([])
  })

  it("renders text parameters", () => {
    const out = renderTemplateComponents(
      [{ type: "body", parameters: [{ type: "text", text: "Hi {{contact.first_name}}" }] }],
      ada
    )
    expect(out).toEqual([{ type: "body", parameters: [{ type: "text", text: "Hi Ada" }] }])
  })

  it("passes through components with no parameters array untouched", () => {
    const comp = { type: "button", sub_type: "url" }
    expect(renderTemplateComponents([comp], ada)).toEqual([comp])
  })

  it("renders media link and filename", () => {
    const out = renderTemplateComponents(
      [
        {
          type: "header",
          parameters: [
            {
              type: "document",
              document: { link: "https://x.test/{{contact.country}}.pdf", filename: "{{contact.name}}.pdf" },
            },
          ],
        },
      ],
      ada
    )
    const param = (out[0] as { parameters: Array<{ document: { link: string; filename: string } }> })
      .parameters[0]
    expect(param.document.link).toBe("https://x.test/GB.pdf")
    expect(param.document.filename).toBe("Ada Lovelace.pdf")
  })

  it("renders currency and date_time fallback values", () => {
    const out = renderTemplateComponents(
      [
        {
          type: "body",
          parameters: [
            { type: "currency", currency: { fallback_value: "{{contact.custom.plan}}", code: "USD" } },
            { type: "date_time", date_time: { fallback_value: "for {{contact.first_name}}" } },
          ],
        },
      ],
      ada
    )
    const params = (out[0] as { parameters: Array<Record<string, { fallback_value: string; code?: string }>> })
      .parameters
    expect(params[0].currency.fallback_value).toBe("gold")
    expect(params[0].currency.code, "unrelated keys must survive").toBe("USD")
    expect(params[1].date_time.fallback_value).toBe("for Ada")
  })

  it("does not mutate the input components", () => {
    const input = [{ type: "body", parameters: [{ type: "text", text: "{{contact.first_name}}" }] }]
    const snapshot = JSON.parse(JSON.stringify(input))
    renderTemplateComponents(input, ada)
    expect(input).toEqual(snapshot)
  })
})

describe("broadcasting/availableContactTokens", () => {
  it("advertises only tokens the renderer actually resolves", () => {
    for (const { key } of availableContactTokens()) {
      const rendered = renderText(key, ada)
      expect(rendered, `${key} did not resolve`).not.toBe(key)
    }
  })
})

import { describe, it, expect } from "vitest"
import {
  buildTemplateDefinition,
  deriveSlotsFromTemplate,
  firstMissingSlot,
  hydrateSlots,
  renderSlotPreview,
  sameSlotShape,
  slotsToMetaComponents,
  summariseTemplate,
  templateNeedsParameters,
} from "@/modules/broadcasting/services/template-slots"

/**
 * CampaignForm.jsx deriveSlotsFromTemplate / slotsToMetaComponents and
 * SendCampaignMessageJob buildTemplateDefinition / summariseTemplateForInbox.
 * A campaign that saves `components: []` for a template with variables fails
 * at Meta for every recipient, so the marshalling is pinned down here.
 */

const canonical = [
  { type: "HEADER", format: "IMAGE", example: { header_handle: ["h"] } },
  { type: "BODY", text: "Hi {{1}}, your order {{2}} ships today." },
  { type: "FOOTER", text: "Reply STOP to opt out" },
  {
    type: "BUTTONS",
    buttons: [
      { type: "QUICK_REPLY", text: "Thanks" },
      { type: "URL", text: "Track", url: "https://acme.test/track/{{1}}" },
      { type: "COPY_CODE", text: "Copy", example: "SAVE20" },
    ],
  },
]

describe("deriveSlotsFromTemplate", () => {
  it("creates one section per parametrised component and one slot per {{N}}", () => {
    const sections = deriveSlotsFromTemplate(canonical)
    expect(sections.map((s) => `${s.section}:${s.sub_type}`)).toEqual([
      "header:image",
      "body:text",
      "button:url",
      "button:copy_code",
    ])
    expect(sections[0].slots[0].mediaKind).toBe("image")
    expect(sections[1].slots).toHaveLength(2)
    expect(sections[2].button_index).toBe(1)
    expect(sections[3].button_index).toBe(2)
  })

  it("returns nothing for a static template", () => {
    expect(deriveSlotsFromTemplate([{ type: "BODY", text: "Hello there" }])).toEqual([])
    expect(templateNeedsParameters([{ type: "BODY", text: "Hello there" }])).toBe(false)
    expect(templateNeedsParameters(canonical)).toBe(true)
  })

  it("handles a TEXT header with a variable", () => {
    const sections = deriveSlotsFromTemplate([{ type: "HEADER", format: "TEXT", text: "Order {{1}}" }])
    expect(sections).toEqual([
      { section: "header", sub_type: "text", slots: [{ kind: "static", value: "", label: "Variable {{1}} (slot 1)" }] },
    ])
  })
})

describe("slotsToMetaComponents", () => {
  it("marshals filled slots into Meta send-shape", () => {
    const sections = deriveSlotsFromTemplate(canonical)
    sections[0].slots[0].value = "https://cdn.test/a.jpg"
    sections[1].slots[0] = { ...sections[1].slots[0], kind: "variable", value: "{{contact.first_name}}" }
    sections[1].slots[1].value = "#1001"
    sections[2].slots[0].value = "abc"
    sections[3].slots[0].value = "SAVE20"

    expect(slotsToMetaComponents(sections)).toEqual([
      { type: "header", parameters: [{ type: "image", image: { link: "https://cdn.test/a.jpg" } }] },
      {
        type: "body",
        parameters: [
          { type: "text", text: "{{contact.first_name}}" },
          { type: "text", text: "#1001" },
        ],
      },
      { type: "button", sub_type: "url", index: "1", parameters: [{ type: "text", text: "abc" }] },
      { type: "button", sub_type: "copy_code", index: "2", parameters: [{ type: "coupon_code", coupon_code: "SAVE20" }] },
    ])
  })

  it("keeps a document filename", () => {
    const out = slotsToMetaComponents([
      { section: "header", sub_type: "document", slots: [{ kind: "static", value: "https://x/y.pdf", label: "", mediaKind: "document", filename: "Invoice.pdf" }] },
    ])
    expect(out).toEqual([{ type: "header", parameters: [{ type: "document", document: { link: "https://x/y.pdf", filename: "Invoice.pdf" } }] }])
  })

  it("firstMissingSlot names the first empty value", () => {
    const sections = deriveSlotsFromTemplate(canonical)
    expect(firstMissingSlot(sections)).toBe("header · image URL")
    sections[0].slots[0].value = "https://x"
    expect(firstMissingSlot(sections)).toMatch(/^body · Variable/)
  })
})

describe("hydrateSlots (edit keeps saved values)", () => {
  it("fills derived slots from saved send-shape components and re-opens tokens as variables", () => {
    const saved = [
      { type: "header", parameters: [{ type: "image", image: { link: "https://cdn.test/a.jpg" } }] },
      { type: "body", parameters: [{ type: "text", text: "{{contact.first_name}}" }, { type: "text", text: "#1001" }] },
      { type: "button", sub_type: "url", index: "1", parameters: [{ type: "text", text: "abc" }] },
    ]
    const sections = hydrateSlots(deriveSlotsFromTemplate(canonical), saved)
    expect(sections[0].slots[0].value).toBe("https://cdn.test/a.jpg")
    expect(sections[1].slots[0]).toMatchObject({ kind: "variable", value: "{{contact.first_name}}" })
    expect(sections[1].slots[1]).toMatchObject({ kind: "static", value: "#1001" })
    expect(sections[2].slots[0].value).toBe("abc")
    expect(sections[3].slots[0].value).toBe("")
    // Round-trips to the same components (plus the still-empty copy code).
    expect(slotsToMetaComponents(sections).slice(0, 3)).toEqual(saved)
  })

  it("is a no-op with nothing saved", () => {
    const derived = deriveSlotsFromTemplate(canonical)
    expect(hydrateSlots(derived, [])).toBe(derived)
  })

  it("sameSlotShape compares sections, sub-types, button index and slot counts", () => {
    const a = deriveSlotsFromTemplate(canonical)
    const b = deriveSlotsFromTemplate(canonical)
    expect(sameSlotShape(a, b)).toBe(true)
    expect(sameSlotShape(a, b.slice(1))).toBe(false)
  })
})

describe("preview", () => {
  it("renders body placeholders from the slots, showing token labels", () => {
    const sections = deriveSlotsFromTemplate(canonical)
    sections[1].slots[0] = { ...sections[1].slots[0], kind: "variable", value: "{{contact.first_name}}" }
    const text = renderSlotPreview("Hi {{1}}, your order {{2}} ships today.", sections, "body", [
      { key: "{{contact.first_name}}", label: "First name" },
    ])
    expect(text).toBe("Hi [First name], your order ___ ships today.")
  })
})

describe("inbox mirror definition", () => {
  const rendered = [
    { type: "header", parameters: [{ type: "image", image: { id: "123" } }] },
    { type: "body", parameters: [{ type: "text", text: "Ada" }, { type: "text", text: "#1001" }] },
  ]

  it("merges rendered parameters into the canonical definition", () => {
    const def = buildTemplateDefinition(canonical, rendered)!
    expect(def[0]).toMatchObject({ type: "HEADER", parameters: rendered[0].parameters })
    expect(def[1]).toMatchObject({ type: "BODY", text: canonical[1].text, parameters: rendered[1].parameters })
    expect(def[2]).toEqual(canonical[2])
  })

  it("returns null when the template is not synced locally", () => {
    expect(buildTemplateDefinition(null, rendered)).toBeNull()
    expect(buildTemplateDefinition([], rendered)).toBeNull()
  })

  it("summarises with the resolved body text, else first param, else the template name", () => {
    const def = buildTemplateDefinition(canonical, rendered)
    expect(summariseTemplate("order_update", rendered, def)).toBe("Hi Ada, your order #1001 ships today.")
    expect(summariseTemplate("order_update", rendered, null)).toBe("Ada")
    expect(summariseTemplate("order_update", [], null)).toBe("[template: order_update]")
  })
})

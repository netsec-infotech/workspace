import { describe, it, expect } from "vitest"
import {
  ensureHtml,
  looksLikeStrategy,
  parseEmailResponse,
  parseSubjectSuggestions,
} from "@/modules/broadcasting/services/email-ai"

/** EmailAiController parsing — models rarely obey the format, so it is lenient. */

describe("parseSubjectSuggestions", () => {
  it("parses a numbered list and strips markdown", () => {
    expect(parseSubjectSuggestions("1. **Save 50%** now\n2) Ready?\n3. Welcome, {{contact.first_name}}")).toEqual([
      "Save 50% now",
      "Ready?",
      "Welcome, {{contact.first_name}}",
    ])
  })

  it("falls back to one candidate per line and drops strategy-like or long lines", () => {
    const out = parseSubjectSuggestions(
      "Big news inside\nUtilize platforms like Instagram to showcase testimonials\n" + "x".repeat(90)
    )
    expect(out).toEqual(["Big news inside"])
  })
})

describe("parseEmailResponse", () => {
  it("reads SUBJECT:/BODY: sections and strips code fences", () => {
    const parsed = parseEmailResponse("```html\nSUBJECT: Hello there\nBODY:\n<p>Hi</p>\n```")
    expect(parsed).toEqual({ subject: "Hello there", body: "<p>Hi</p>" })
  })

  it("accepts a JSON object", () => {
    expect(parseEmailResponse('{"subject":"S","body":"<p>B</p>"}')).toEqual({ subject: "S", body: "<p>B</p>" })
  })

  it("uses the first line as subject otherwise, converting markdown to HTML", () => {
    const parsed = parseEmailResponse("Welcome aboard\n\nHi **there**,\n\n- one\n- two")!
    expect(parsed.subject).toBe("Welcome aboard")
    expect(parsed.body).toContain("<strong>there</strong>")
    expect(parsed.body).toContain("<li")
    expect(parsed.body).toMatch(/^<p /)
  })

  it("returns null for a one-liner", () => {
    expect(parseEmailResponse("nope")).toBeNull()
  })
})

describe("ensureHtml", () => {
  it("trusts existing HTML", () => {
    expect(ensureHtml("<p>x</p>")).toBe("<p>x</p>")
  })
  it("converts headings, paragraphs and line breaks", () => {
    const html = ensureHtml("## Title\n\nLine one\nLine two")
    expect(html).toContain("<h2 ")
    expect(html).toContain("Line one<br>Line two")
  })
})

describe("looksLikeStrategy", () => {
  it("flags marketing-plan prose without a greeting", () => {
    expect(looksLikeStrategy("<p>Marketing strategy: target audience is Gen Z; use influencer posts.</p>")).toBe(true)
  })
  it("passes a real email", () => {
    expect(looksLikeStrategy("<p>Hi {{contact.first_name}}, your order shipped today.</p>")).toBe(false)
  })
})

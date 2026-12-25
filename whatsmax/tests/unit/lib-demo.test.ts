import { describe, it, expect } from "vitest"
import {
  maskPhone,
  maskEmail,
  maskName,
  maskText,
  maskArrayValues,
  maskValue,
  maskContact,
  demoName,
  demoEmail,
  demoPhone,
  demoText,
  isDemo,
  isDemoAllowedWrite,
} from "@/lib/demo"

/**
 * Demo mode is what makes the public sales demo safe to expose. If masking
 * leaks a full phone number or address, real customer PII goes public.
 * Expectations mirror App\Support\Demo in the Laravel app.
 */
describe("lib/demo masking", () => {
  it("keeps only the first two and last two digits of a phone", () => {
    expect(maskPhone("+15551234567")).toBe("+15•••••••67")
    expect(maskPhone("15551234567")).toBe("15•••••••67")
    expect(maskPhone("+15551234567")).not.toContain("5551234")
  })

  it("fully masks short or empty phone values", () => {
    expect(maskPhone("1234")).toBe("••••")
    expect(maskPhone("12")).toBe("••")
    expect(maskPhone("1")).toBe("••")
    expect(maskPhone("")).toBe("")
    expect(maskPhone(null)).toBe("")
    expect(maskPhone(undefined)).toBe("")
  })

  it("masks an email down to a two-character local part and the TLD", () => {
    expect(maskEmail("jane.doe@example.com")).toBe("ja••••••@•••.com")
    expect(maskEmail("jane.doe@example.com")).not.toContain("example")
    expect(maskEmail(null)).toBe("")
  })

  it("masks a value that is not an email as a name", () => {
    expect(maskEmail("not-an-email")).toBe("n•••••••••••")
    expect(maskEmail("not-an-email")).not.toContain("email")
  })

  it("handles a very short local part and multi-level domains", () => {
    expect(maskEmail("a@b.co")).toBe("a•@•••.co")
    expect(maskEmail("jo@mail.example.co.uk")).toBe("j•@•••.uk")
  })

  it("reduces a name to initials", () => {
    expect(maskName("Jane Doe")).toBe("J••• D••")
    expect(maskName("Ada")).toBe("A••")
    expect(maskName("A")).toBe("•")
    expect(maskName("")).toBe("")
  })

  it("strips emails and phone numbers out of free text", () => {
    const masked = maskText("Call +1 555 123 4567 or email jane.doe@example.com today")
    expect(masked).not.toMatch(/jane\.doe@example\.com/)
    expect(masked).not.toMatch(/555.?123.?4567/)
    expect(masked).toContain("Call")
    expect(masked).toContain("today")
  })

  it("leaves ordinary text untouched", () => {
    expect(maskText("Your order #12 has shipped")).toBe("Your order #12 has shipped")
    expect(maskText(null)).toBe("")
  })

  it("redacts every scalar in a custom-fields object", () => {
    expect(
      maskArrayValues({
        vip: true,
        nickname: "Janey",
        spend: 1200,
        blank: "",
        missing: null,
        nested: { street: "12 Main St" },
      })
    ).toEqual({
      vip: true,
      nickname: "••••••",
      spend: "••••••",
      blank: "",
      missing: null,
      nested: { street: "••••••" },
    })
  })

  it("dispatches by mask type (Demo::maskValue)", () => {
    expect(maskValue("+15551234567", "phone")).toBe("+15•••••••67")
    expect(maskValue("Jane", "name")).toBe("J•••")
    expect(maskValue("https://acme.test", "redact")).toBe("••••••")
    expect(maskValue(51.5, "null")).toBeNull()
    expect(maskValue(null, "text")).toBeNull()
  })
})

describe("lib/demo mode switches", () => {
  // The suite runs with APP_DEMO_MODE=false (tests/setup/env.ts), so the
  // conditional helpers and the field maps must all be pass-throughs.
  it("is off in the test environment", () => {
    expect(isDemo()).toBe(false)
  })

  it("leaves values untouched outside demo mode", () => {
    expect(demoName("Jane Doe")).toBe("Jane Doe")
    expect(demoEmail("jane@example.com")).toBe("jane@example.com")
    expect(demoPhone("+15551234567")).toBe("+15551234567")
    expect(demoText("Call +1 555 123 4567")).toBe("Call +1 555 123 4567")
  })

  it("returns a contact unchanged outside demo mode", () => {
    const contact = { uuid: "u1", first_name: "Jane", phone_e164: "+15551234567" }
    expect(maskContact(contact)).toEqual(contact)
  })

  it("keeps impersonation writes available in demo mode", () => {
    expect(isDemoAllowedWrite("/api/admin/clients/12/impersonate")).toBe(true)
    expect(isDemoAllowedWrite("/api/admin/impersonation/stop")).toBe(true)
    expect(isDemoAllowedWrite("/api/app/contacts")).toBe(false)
    expect(isDemoAllowedWrite("/api/admin/clients")).toBe(false)
  })
})

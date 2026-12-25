import { describe, it, expect } from "vitest"
import { parseAbilities, tokenCan } from "@/lib/bearer"

/**
 * Ability scoping is the only thing standing between a read-only public API
 * token and a write endpoint, so the wildcard/deny logic gets explicit cases.
 */
describe("lib/bearer ability scoping", () => {
  it("treats a missing or empty ability list as NO access (Sanctum: only createToken picks `*`)", () => {
    expect(parseAbilities(null)).toEqual([])
    expect(parseAbilities("[]")).toEqual([])
    expect(parseAbilities("")).toEqual([])
    expect(tokenCan([], "contacts:read")).toBe(false)
    expect(tokenCan([])).toBe(false)
  })

  it("parses a JSON ability array", () => {
    expect(parseAbilities('["contacts:read","contacts:write"]')).toEqual([
      "contacts:read",
      "contacts:write",
    ])
  })

  it("grants nothing on malformed JSON rather than widening to full access", () => {
    expect(parseAbilities("{not json")).toEqual([])
    expect(parseAbilities('"a string"')).toEqual([])
    expect(parseAbilities('[1, "", "contacts:read"]')).toEqual(["contacts:read"])
  })

  it("grants everything to a wildcard token", () => {
    expect(tokenCan(["*"], "contacts:write")).toBe(true)
    expect(tokenCan(["*"])).toBe(true)
  })

  it("grants only the listed abilities to a scoped token", () => {
    const abilities = ["contacts:read", "campaigns:read"]
    expect(tokenCan(abilities, "contacts:read")).toBe(true)
    expect(tokenCan(abilities, "contacts:write")).toBe(false)
    expect(tokenCan(abilities, "billing:read")).toBe(false)
  })

  it("allows an unscoped endpoint for any token", () => {
    expect(tokenCan(["contacts:read"])).toBe(true)
  })

  it("does not treat a prefix as a match", () => {
    expect(tokenCan(["contacts"], "contacts:read")).toBe(false)
    expect(tokenCan(["contacts:read"], "contacts")).toBe(false)
  })
})

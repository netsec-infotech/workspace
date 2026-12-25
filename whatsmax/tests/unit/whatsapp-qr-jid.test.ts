import { describe, it, expect } from "vitest"
import {
  groupIdFromJid,
  isBroadcastJid,
  isGroupJid,
  isLidJid,
  isUserJid,
  jidToPhone,
  normalizeJid,
  pairingDigits,
  toJid,
} from "@/modules/whatsapp-qr/services/jid"

describe("normalizeJid", () => {
  it("strips the device suffix WhatsApp appends", () => {
    expect(normalizeJid("8801700000000:12@s.whatsapp.net")).toBe("8801700000000@s.whatsapp.net")
    expect(normalizeJid("8801700000000@s.whatsapp.net")).toBe("8801700000000@s.whatsapp.net")
  })

  it("handles empty and malformed input without throwing", () => {
    expect(normalizeJid(null)).toBe("")
    expect(normalizeJid(undefined)).toBe("")
    expect(normalizeJid("  ")).toBe("")
    expect(normalizeJid("no-at-sign")).toBe("no-at-sign")
  })
})

describe("jid classification", () => {
  it("tells users, groups, LIDs and broadcast apart", () => {
    expect(isUserJid("8801700000000@s.whatsapp.net")).toBe(true)
    expect(isGroupJid("120363000000000000@g.us")).toBe(true)
    expect(isLidJid("12345678901234@lid")).toBe(true)
    expect(isBroadcastJid("status@broadcast")).toBe(true)

    expect(isGroupJid("8801700000000@s.whatsapp.net")).toBe(false)
    expect(isUserJid("120363000000000000@g.us")).toBe(false)
  })

  it("extracts a group id", () => {
    expect(groupIdFromJid("120363000000000000@g.us")).toBe("120363000000000000")
    expect(groupIdFromJid("8801700000000@s.whatsapp.net")).toBeNull()
  })
})

describe("toJid", () => {
  it("accepts E.164, bare digits and an existing jid", () => {
    expect(toJid("+8801700000000")).toBe("8801700000000@s.whatsapp.net")
    expect(toJid("8801700000000")).toBe("8801700000000@s.whatsapp.net")
    expect(toJid("+880 170-000 0000")).toBe("8801700000000@s.whatsapp.net")
    expect(toJid("8801700000000@s.whatsapp.net")).toBe("8801700000000@s.whatsapp.net")
  })

  it("passes a group jid through untouched", () => {
    expect(toJid("120363000000000000@g.us")).toBe("120363000000000000@g.us")
  })

  it("returns an empty string for nothing usable, so callers fail loudly", () => {
    expect(toJid(null)).toBe("")
    expect(toJid("")).toBe("")
    expect(toJid("abc")).toBe("")
  })
})

describe("jidToPhone", () => {
  it("converts a user jid to E.164", () => {
    expect(jidToPhone("8801700000000@s.whatsapp.net")).toBe("+8801700000000")
    expect(jidToPhone("8801700000000:3@s.whatsapp.net")).toBe("+8801700000000")
  })

  it("NEVER fabricates a phone number from a LID", () => {
    // A LID is an opaque identity, not a number. Turning one into a phone
    // creates a contact that can never actually be messaged.
    expect(jidToPhone("12345678901234@lid")).toBeNull()
  })

  it("returns null for groups and broadcast", () => {
    expect(jidToPhone("120363000000000000@g.us")).toBeNull()
    expect(jidToPhone("status@broadcast")).toBeNull()
  })

  it("rejects digit strings that cannot be an E.164 number", () => {
    expect(jidToPhone("123@s.whatsapp.net")).toBeNull() // too short
    expect(jidToPhone("1234567890123456@s.whatsapp.net")).toBeNull() // > 15 digits
    expect(jidToPhone("0801700000000@s.whatsapp.net")).toBeNull() // leading zero
  })
})

describe("pairingDigits", () => {
  it("strips everything that is not a digit", () => {
    expect(pairingDigits("+880 170-000 0000")).toBe("8801700000000")
    expect(pairingDigits(null)).toBe("")
  })
})

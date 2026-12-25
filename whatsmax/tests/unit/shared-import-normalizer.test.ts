import { describe, it, expect } from "vitest"
import {
  normalizeImportPhone,
  normalizeImportRow,
  detectImportField,
  detectDelimiter,
  parseCsvMatrix,
  csvToRecords,
  isTruthyFlag,
  isValidImportEmail,
} from "@/modules/shared/import-normalizer"

/**
 * Ports of ContactService::normalizeImportRow / normalizeImportPhone and the
 * ImportCsvModal parser. A regression here changes WHO gets imported and
 * therefore who receives campaigns.
 */
describe("normalizeImportPhone", () => {
  it("accepts E.164 as-is", () => {
    expect(normalizeImportPhone("+14155551234")).toBe("+14155551234")
  })
  it("strips formatting, converts 00 → + and prefixes bare digits", () => {
    expect(normalizeImportPhone("+1 (415) 555-1234")).toBe("+14155551234")
    expect(normalizeImportPhone("0044 20 7946 0958")).toBe("+442079460958")
    expect(normalizeImportPhone("14155551234")).toBe("+14155551234")
    expect(normalizeImportPhone("  +1.415.555.1234 ")).toBe("+14155551234")
  })
  it("rejects implausible numbers", () => {
    expect(normalizeImportPhone("")).toBeNull()
    expect(normalizeImportPhone("+0123456789")).toBeNull()
    expect(normalizeImportPhone("12345")).toBeNull()
    expect(normalizeImportPhone("+1234567890123456")).toBeNull()
    expect(normalizeImportPhone("call me")).toBeNull()
  })
})

describe("detectImportField", () => {
  it("matches header aliases after normalisation", () => {
    expect(detectImportField("Opt-in WhatsApp")).toBe("opt_in_whatsapp")
    expect(detectImportField(" Phone Number ")).toBe("phone_e164")
    expect(detectImportField("E-mail")).toBe("email")
    expect(detectImportField("Given name")).toBe("first_name")
    expect(detectImportField("Labels")).toBe("tags")
    expect(detectImportField("Favourite colour")).toBeNull()
  })
})

describe("normalizeImportRow", () => {
  it("maps raw CSV headers onto contact fields", () => {
    const row = normalizeImportRow({
      "First Name": " Ada ",
      "Last Name": "Lovelace",
      Phone: "(415) 555-1234",
      "E-mail": "ADA@Example.com",
      Country: "gb",
      Language: "EN",
      Tags: "vip, newsletter; vip",
      "Opt-in SMS": "no",
    })
    expect(row).toEqual({
      first_name: "Ada",
      last_name: "Lovelace",
      phone_e164: "+4155551234",
      email: "ada@example.com",
      country: "GB",
      language: "en",
      opt_in_sms: false,
      tags: ["vip", "newsletter"],
    })
  })

  it("splits a combined name column and never emits empty name fields", () => {
    expect(normalizeImportRow({ name: "Grace Brewster Hopper", phone: "+14155551234" })).toMatchObject({
      first_name: "Grace",
      last_name: "Brewster Hopper",
    })
    const noName = normalizeImportRow({ phone: "+14155551234", first_name: "" })
    expect("first_name" in noName).toBe(false)
    expect("last_name" in noName).toBe(false)
  })

  it("drops invalid phones and emails instead of storing garbage", () => {
    const row = normalizeImportRow({ phone: "n/a", email: "not-an-email" })
    expect(row.phone_e164).toBeUndefined()
    expect(row.email).toBeUndefined()
  })

  it("honours opt-in columns with Laravel truthiness", () => {
    for (const v of ["yes", "Y", "TRUE", "1", "on"]) expect(isTruthyFlag(v)).toBe(true)
    for (const v of ["no", "0", "", "off", "maybe"]) expect(isTruthyFlag(v)).toBe(false)
    expect(normalizeImportRow({ opt_in_whatsapp: "Yes", opt_in_email: "0" })).toMatchObject({
      opt_in_whatsapp: true,
      opt_in_email: false,
    })
  })

  it("caps name / tag lengths by code point", () => {
    const long = "é".repeat(200)
    const row = normalizeImportRow({ first_name: long, tags: "x".repeat(100) })
    expect(Array.from(row.first_name!).length).toBe(128)
    expect(row.tags[0].length).toBe(64)
  })
})

describe("email validation", () => {
  it("accepts ordinary addresses and rejects junk", () => {
    expect(isValidImportEmail("jane.doe+tag@example.co.uk")).toBe(true)
    expect(isValidImportEmail("jane@localhost")).toBe(false)
    expect(isValidImportEmail("@example.com")).toBe(false)
    expect(isValidImportEmail("a@" + "b".repeat(200) + ".com")).toBe(false)
  })
})

describe("CSV parsing", () => {
  it("detects the delimiter from the first line", () => {
    expect(detectDelimiter("a,b,c\n1,2,3")).toBe(",")
    expect(detectDelimiter("a;b;c\n1;2;3")).toBe(";")
    expect(detectDelimiter("a\tb\tc")).toBe("\t")
    expect(detectDelimiter("a|b|c")).toBe("|")
    expect(detectDelimiter("single")).toBe(",")
  })

  it("handles quoted delimiters, escaped quotes and embedded newlines", () => {
    const rows = parseCsvMatrix('name,note\n"Doe, Jane","said ""hi""\nthen left"\n\n', ",")
    expect(rows).toEqual([
      ["name", "note"],
      ["Doe, Jane", 'said "hi"\nthen left'],
    ])
  })

  it("strips the BOM, pads ragged rows and honours the row limit", () => {
    const text = "﻿Phone;Name\n+14155551234;Jane\n+14155555678\n+14155559999;Extra;cell\n"
    const records = csvToRecords(text, 2)
    expect(records).toEqual([
      { Phone: "+14155551234", Name: "Jane" },
      { Phone: "+14155555678", Name: "" },
    ])
    expect(detectImportField(Object.keys(records[0])[0])).toBe("phone_e164")
  })
})

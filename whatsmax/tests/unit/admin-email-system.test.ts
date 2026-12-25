import { describe, it, expect } from "vitest"
import {
  keepsStoredPassword,
  placeholderToken,
  serializeSmtp,
  sortSmtpConfigs,
  templateMeta,
} from "@/components/admin/content/email-system/shared"
import {
  passwordPatch,
  requestedActive,
  smtpStoreSchema,
  smtpUpdateSchema,
} from "@/app/api/admin/email-system/smtp/schema"
import { decrypt } from "@/lib/crypto"

/**
 * Pure logic behind the admin Email System (multi-SMTP + template meta).
 * Rules come from Laravel's EmailSystemController / SmtpConfiguration.
 */

const valid = {
  host: "smtp.example.com",
  port: 587,
  username: "mailer",
  password: "s3cret",
  encryption: "tls",
  from_email: "no-reply@example.com",
  from_name: "Example",
}

describe("serializeSmtp", () => {
  const row = { id: 7, ...valid, password: "ciphertext", is_active: true }

  it("never carries the password, only whether one is stored", () => {
    const out = serializeSmtp(row)
    expect(out).not.toHaveProperty("password")
    expect(JSON.stringify(out)).not.toContain("ciphertext")
    expect(out.has_password).toBe(true)
    expect(serializeSmtp({ ...row, password: "" }).has_password).toBe(false)
  })

  it("adds the host:port summary", () => {
    expect(serializeSmtp(row).summary).toBe("smtp.example.com:587")
  })
})

describe("sortSmtpConfigs", () => {
  it("puts the active configuration first, then oldest first", () => {
    const rows = [
      { id: 3, is_active: false },
      { id: 1, is_active: false },
      { id: 2, is_active: true },
    ]
    expect(sortSmtpConfigs(rows).map((r) => r.id)).toEqual([2, 1, 3])
    expect(rows.map((r) => r.id)).toEqual([3, 1, 2]) // input untouched
  })
})

describe("password handling", () => {
  it("treats blank, missing and masked values as keep-the-stored-one", () => {
    for (const v of ["", null, undefined, "••••••••", "********"]) {
      expect(keepsStoredPassword(v), String(v)).toBe(true)
      expect(passwordPatch(v)).toEqual({})
    }
  })

  it("encrypts a real new password", () => {
    expect(keepsStoredPassword("n3w-pass")).toBe(false)
    const patch = passwordPatch("n3w-pass")
    expect(patch.password).toBeTruthy()
    expect(patch.password).not.toBe("n3w-pass")
    expect(decrypt(patch.password!)).toBe("n3w-pass")
  })
})

describe("smtp schemas", () => {
  it("store requires a password, update does not", () => {
    expect(smtpStoreSchema.safeParse(valid).success).toBe(true)
    expect(smtpStoreSchema.safeParse({ ...valid, password: "" }).success).toBe(false)
    expect(smtpStoreSchema.safeParse({ ...valid, password: undefined }).success).toBe(false)
    expect(smtpUpdateSchema.safeParse({ ...valid, password: "" }).success).toBe(true)
    expect(smtpUpdateSchema.safeParse({ ...valid, password: null }).success).toBe(true)
    expect(smtpUpdateSchema.safeParse({ ...valid, password: undefined }).success).toBe(true)
  })

  it("accepts only tls / ssl / none", () => {
    for (const encryption of ["tls", "ssl", "none"]) {
      expect(smtpStoreSchema.safeParse({ ...valid, encryption }).success, encryption).toBe(true)
    }
    expect(smtpStoreSchema.safeParse({ ...valid, encryption: "starttls" }).success).toBe(false)
  })

  it("bounds the port to 1-65535 and coerces numeric strings", () => {
    expect(smtpStoreSchema.safeParse({ ...valid, port: 0 }).success).toBe(false)
    expect(smtpStoreSchema.safeParse({ ...valid, port: 65536 }).success).toBe(false)
    expect(smtpStoreSchema.parse({ ...valid, port: "465" }).port).toBe(465)
  })

  it("requires a valid from_email and the other required fields", () => {
    expect(smtpStoreSchema.safeParse({ ...valid, from_email: "nope" }).success).toBe(false)
    for (const key of ["host", "username", "from_name"] as const) {
      expect(smtpStoreSchema.safeParse({ ...valid, [key]: "  " }).success, key).toBe(false)
    }
  })

  it("reads Laravel's `activate` flag, with `is_active` as an alias", () => {
    expect(requestedActive(smtpStoreSchema.parse(valid))).toBeUndefined()
    expect(requestedActive(smtpStoreSchema.parse({ ...valid, activate: true }))).toBe(true)
    expect(requestedActive(smtpStoreSchema.parse({ ...valid, is_active: true }))).toBe(true)
    expect(requestedActive(smtpStoreSchema.parse({ ...valid, activate: false, is_active: true }))).toBe(false)
  })
})

describe("templateMeta", () => {
  it("lifts description and placeholders out of meta", () => {
    expect(
      templateMeta({ description: "Sent on signup.", placeholders: ["app_name", "user_name"] })
    ).toEqual({ description: "Sent on signup.", placeholders: ["app_name", "user_name"] })
  })

  it("survives missing or malformed meta", () => {
    const empty = { description: null, placeholders: [] }
    expect(templateMeta(null)).toEqual(empty)
    expect(templateMeta(undefined)).toEqual(empty)
    expect(templateMeta("x")).toEqual(empty)
    expect(templateMeta([])).toEqual(empty)
    expect(templateMeta({ description: "  ", placeholders: "app_name" })).toEqual(empty)
    expect(templateMeta({ placeholders: ["ok", 3, "", null] }).placeholders).toEqual(["ok"])
  })

  it("formats a placeholder as a {{token}}", () => {
    expect(placeholderToken("reset_url")).toBe("{{reset_url}}")
  })
})

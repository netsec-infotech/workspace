import { describe, it, expect } from "vitest"
import { clientIp } from "@/lib/rate-limit"
import { isPublicIp, describeBlockedUrl } from "@/lib/ssrf-guard"
import { sniffType, assertAllowedUpload, safeFilename, UnsupportedUploadError } from "@/lib/upload-safety"
import { checkoutBelongsToUser } from "@/modules/billing/shared"

/**
 * Regressions for the issues raised in the CodeCanyon security review. Each
 * block names the behaviour that used to be wrong.
 */

const headers = (h: Record<string, string>) => ({ headers: new Headers(h) })

describe("clientIp — lockouts cannot be reset with a forged header", () => {
  it("reads the hop our proxy appended, not the one the client supplied", () => {
    // Client seeds "1.2.3.4"; nginx appends the real peer. The left-most entry
    // is attacker-chosen, so the right-most is the one to trust.
    expect(clientIp(headers({ "x-forwarded-for": "1.2.3.4, 203.0.113.9" }))).toBe("203.0.113.9")
  })

  it("is stable across forged prefixes, so the throttle key does not change", () => {
    const a = clientIp(headers({ "x-forwarded-for": "9.9.9.9, 203.0.113.9" }))
    const b = clientIp(headers({ "x-forwarded-for": "8.8.8.8, 203.0.113.9" }))
    expect(a).toBe(b)
  })

  it("falls back to x-real-ip, then to a constant", () => {
    expect(clientIp(headers({ "x-real-ip": "203.0.113.10" }))).toBe("203.0.113.10")
    expect(clientIp(headers({}))).toBe("unknown")
    expect(clientIp(null)).toBe("unknown")
  })

  it("handles a single-hop header", () => {
    expect(clientIp(headers({ "x-forwarded-for": "203.0.113.11" }))).toBe("203.0.113.11")
  })
})

describe("ssrf-guard — tenant URLs cannot reach the internal network", () => {
  it("rejects loopback, private, link-local and CGNAT addresses", () => {
    for (const ip of ["127.0.0.1", "10.0.0.5", "192.168.1.1", "172.16.0.1", "169.254.169.254", "100.64.0.1", "0.0.0.0"]) {
      expect(isPublicIp(ip), ip).toBe(false)
    }
  })

  it("rejects IPv6 loopback, unique-local, link-local and mapped private v4", () => {
    for (const ip of ["::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1"]) {
      expect(isPublicIp(ip), ip).toBe(false)
    }
  })

  it("accepts ordinary public addresses", () => {
    expect(isPublicIp("8.8.8.8")).toBe(true)
    expect(isPublicIp("2001:4860:4860::8888")).toBe(true)
  })

  it("blocks a literal-IP URL aimed at the metadata service", async () => {
    expect(await describeBlockedUrl("http://169.254.169.254/latest/meta-data/")).toMatch(/public host/i)
  })

  it("blocks non-http schemes", async () => {
    expect(await describeBlockedUrl("file:///etc/passwd")).toMatch(/http/i)
    expect(await describeBlockedUrl("gopher://127.0.0.1:6379")).toMatch(/http/i)
  })
})

describe("upload-safety — the browser's file type is not trusted", () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)])
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')
  const html = Buffer.from("<!DOCTYPE html><html><body><script>alert(1)</script></body></html>")

  it("identifies a real PNG by its magic bytes", () => {
    expect(sniffType(png)).toEqual({ mime: "image/png", ext: ".png" })
  })

  it("refuses SVG and HTML however they are labelled", () => {
    expect(sniffType(svg)).toBeNull()
    expect(sniffType(html)).toBeNull()
    expect(() => assertAllowedUpload(svg, { mimes: ["image/png", "image/svg+xml"] })).toThrow(UnsupportedUploadError)
    expect(() => assertAllowedUpload(html, { prefixes: ["image/"] })).toThrow(UnsupportedUploadError)
  })

  it("refuses bytes that do not match the allowlist", () => {
    expect(() => assertAllowedUpload(png, { mimes: ["application/pdf"] })).toThrow(UnsupportedUploadError)
    expect(assertAllowedUpload(png, { prefixes: ["image/"] }).mime).toBe("image/png")
  })

  it("forces the stored extension to match the content, not the name", () => {
    const sniffed = assertAllowedUpload(png, { prefixes: ["image/"] })
    expect(safeFilename("payload.html", sniffed)).toBe("payload.png")
    expect(safeFilename("../../etc/passwd", sniffed)).toBe("passwd.png")
    expect(safeFilename("a\u0000b.php", sniffed)).toBe("ab.png")
  })
})

describe("checkout fulfilment is bound to the paying account", () => {
  it("refuses a session whose metadata names another user", () => {
    expect(checkoutBelongsToUser(7, 7)).toBe(true)
    expect(checkoutBelongsToUser(7, 8)).toBe(false)
  })

  it("allows server-side paths that have no session (webhooks)", () => {
    expect(checkoutBelongsToUser(7, null)).toBe(true)
    expect(checkoutBelongsToUser(7, undefined)).toBe(true)
  })
})

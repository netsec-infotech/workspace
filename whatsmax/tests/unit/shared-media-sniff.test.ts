import { describe, it, expect } from "vitest"
import {
  sniffFileKind,
  resolveMediaMime,
  resolveAvatarImage,
} from "@/modules/shared/services/media-service"

/**
 * Upload validation must trust the BYTES, not the browser-supplied type — a
 * renamed .html served from the app origin is stored XSS.
 */
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46])
const GIF = Buffer.from("GIF89a\0\0")
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBPVP8 ")])
const WAV = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WAVEfmt ")])
const PDF = Buffer.from("%PDF-1.7\n")
const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0])
const OLE = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
const M4A = Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from("ftypM4A ")])
const MP3 = Buffer.from("ID3\x04\0\0\0\0")
const HTML = Buffer.from("<!DOCTYPE html><html><script>alert(1)</script>")
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>')
const CSV = Buffer.from("﻿name,phone\nJane,+14155551234\n")

describe("sniffFileKind", () => {
  it("identifies the allowed families by magic bytes", () => {
    expect(sniffFileKind(PNG)).toBe("png")
    expect(sniffFileKind(JPEG)).toBe("jpeg")
    expect(sniffFileKind(GIF)).toBe("gif")
    expect(sniffFileKind(WEBP)).toBe("webp")
    expect(sniffFileKind(WAV)).toBe("wav")
    expect(sniffFileKind(PDF)).toBe("pdf")
    expect(sniffFileKind(ZIP)).toBe("zip")
    expect(sniffFileKind(OLE)).toBe("ole")
    expect(sniffFileKind(M4A)).toBe("isobmff")
    expect(sniffFileKind(MP3)).toBe("mp3")
    expect(sniffFileKind(CSV)).toBe("text")
  })
  it("refuses markup and binary junk as text", () => {
    expect(sniffFileKind(HTML)).toBeNull()
    expect(sniffFileKind(SVG)).toBeNull()
    expect(sniffFileKind(new Uint8Array([0x01, 0x00, 0x02]))).toBeNull()
    expect(sniffFileKind(new Uint8Array())).toBeNull()
  })
})

describe("resolveMediaMime", () => {
  it("returns the canonical type when bytes and declaration agree", () => {
    expect(resolveMediaMime(PNG, "image/png", "a.png")).toBe("image/png")
    expect(resolveMediaMime(PDF, "application/pdf", "doc.pdf")).toBe("application/pdf")
  })
  it("normalises browser spellings: x-m4a / x-wav / jpg", () => {
    expect(resolveMediaMime(M4A, "audio/x-m4a", "voice.m4a")).toBe("audio/mp4")
    expect(resolveMediaMime(WAV, "audio/x-wav", "voice.wav")).toBe("audio/wav")
    expect(resolveMediaMime(JPEG, "image/jpg", "p.jpg")).toBe("image/jpeg")
  })
  it("falls back to the extension for empty / OS-specific declarations", () => {
    expect(resolveMediaMime(CSV, "application/vnd.ms-excel", "list.csv")).toBe("text/csv")
    expect(resolveMediaMime(ZIP, "", "report.xlsx")).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    expect(resolveMediaMime(PNG, "application/octet-stream", "blob")).toBe("image/png")
  })
  it("rejects a declared type the bytes contradict, and disallowed content", () => {
    expect(resolveMediaMime(HTML, "image/png", "evil.png")).toBeNull()
    expect(resolveMediaMime(HTML, "text/plain", "evil.txt")).toBeNull()
    expect(resolveMediaMime(SVG, "image/svg+xml", "evil.svg")).toBeNull()
    expect(resolveMediaMime(PNG, "audio/mpeg", "song.mp3")).toBeNull()
  })
})

describe("resolveAvatarImage", () => {
  it("accepts jpg/png/webp/gif only, by content", () => {
    expect(resolveAvatarImage(PNG)).toEqual({ mime: "image/png", ext: "png" })
    expect(resolveAvatarImage(JPEG)).toEqual({ mime: "image/jpeg", ext: "jpg" })
    expect(resolveAvatarImage(WEBP)?.ext).toBe("webp")
    expect(resolveAvatarImage(GIF)?.ext).toBe("gif")
    expect(resolveAvatarImage(PDF)).toBeNull()
    expect(resolveAvatarImage(HTML)).toBeNull()
  })
})

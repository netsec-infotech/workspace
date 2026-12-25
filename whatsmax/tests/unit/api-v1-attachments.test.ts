import { describe, it, expect } from "vitest"
import {
  resolveAttachmentMime,
  attachmentMessageType,
  extensionFor,
  MAX_ATTACHMENT_BYTES,
} from "@/app/api/v1/_lib/attachments"

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13])
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46])
const PDF = new TextEncoder().encode("%PDF-1.4\n%âãÏÓ\n")
const AMR = new TextEncoder().encode("#!AMR\n\x3c\x48")
const HTML = new TextEncoder().encode("<html><script>alert(1)</script></html>")

describe("mobile reply attachment rules (mimes:jpg,…,txt + content sniffing)", () => {
  it("accepts allowed extensions whose bytes match", () => {
    expect(resolveAttachmentMime(PNG, "photo.png")).toBe("image/png")
    expect(resolveAttachmentMime(JPEG, "photo.JPG")).toBe("image/jpeg")
    expect(resolveAttachmentMime(PDF, "invoice.pdf")).toBe("application/pdf")
    expect(resolveAttachmentMime(AMR, "voice.amr")).toBe("audio/amr")
    expect(resolveAttachmentMime(new TextEncoder().encode("hello"), "note.txt")).toBe("text/plain")
  })

  it("rejects extensions outside the allow-list", () => {
    expect(resolveAttachmentMime(PNG, "photo.gif")).toBeNull()
    expect(resolveAttachmentMime(new Uint8Array([0x4d, 0x5a]), "tool.exe")).toBeNull()
    expect(resolveAttachmentMime(HTML, "page.html")).toBeNull()
  })

  it("rejects files whose bytes do not match their extension (renamed html/svg)", () => {
    expect(resolveAttachmentMime(HTML, "page.txt")).toBeNull()
    expect(resolveAttachmentMime(PNG, "photo.jpg")).toBeNull()
  })

  it("auto-detects the message type like MobileConversationController@reply", () => {
    expect(attachmentMessageType("image/png")).toBe("image")
    expect(attachmentMessageType("video/mp4")).toBe("video")
    expect(attachmentMessageType("application/pdf")).toBe("document")
    expect(attachmentMessageType("audio/mpeg")).toBe("audio")
  })

  it("keeps the original extension when it agrees with the sniffed type", () => {
    expect(extensionFor("a.jpeg", "image/jpeg")).toBe("jpeg")
    expect(extensionFor("a.bin", "image/png")).toBe("png")
  })

  it("caps uploads at 20 MB (max:20480)", () => {
    expect(MAX_ATTACHMENT_BYTES).toBe(20480 * 1024)
  })
})

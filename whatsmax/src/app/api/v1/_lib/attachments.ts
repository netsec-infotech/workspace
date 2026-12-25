import path from "path"
import { sniffFileKind, type FileKind } from "@/modules/shared/services/media-service"

/**
 * Mobile reply attachments — the Laravel rule
 * `file|max:20480|mimes:jpg,jpeg,png,webp,mp4,3gp,mov,mp3,aac,m4a,amr,ogg,pdf,doc,docx,xls,xlsx,ppt,pptx,txt`
 * (MobileConversationController@reply). Laravel's `mimes:` sniffs the bytes,
 * so the content is checked here too rather than trusting `file.type`.
 */

export const MAX_ATTACHMENT_BYTES = 20480 * 1024

export const ATTACHMENT_EXTENSIONS = [
  "jpg", "jpeg", "png", "webp", "mp4", "3gp", "mov", "mp3", "aac", "m4a", "amr", "ogg",
  "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt",
] as const

const BY_EXT: Record<string, { mime: string; kinds: (FileKind | "amr" | "aac")[] }> = {
  jpg: { mime: "image/jpeg", kinds: ["jpeg"] },
  jpeg: { mime: "image/jpeg", kinds: ["jpeg"] },
  png: { mime: "image/png", kinds: ["png"] },
  webp: { mime: "image/webp", kinds: ["webp"] },
  mp4: { mime: "video/mp4", kinds: ["isobmff"] },
  "3gp": { mime: "video/3gpp", kinds: ["isobmff"] },
  mov: { mime: "video/quicktime", kinds: ["isobmff"] },
  mp3: { mime: "audio/mpeg", kinds: ["mp3"] },
  aac: { mime: "audio/aac", kinds: ["mp3", "aac"] },
  m4a: { mime: "audio/mp4", kinds: ["isobmff"] },
  amr: { mime: "audio/amr", kinds: ["amr"] },
  ogg: { mime: "audio/ogg", kinds: ["ogg"] },
  pdf: { mime: "application/pdf", kinds: ["pdf"] },
  doc: { mime: "application/msword", kinds: ["ole"] },
  docx: {
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    kinds: ["zip"],
  },
  xls: { mime: "application/vnd.ms-excel", kinds: ["ole"] },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", kinds: ["zip"] },
  ppt: { mime: "application/vnd.ms-powerpoint", kinds: ["ole"] },
  pptx: {
    mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    kinds: ["zip"],
  },
  txt: { mime: "text/plain", kinds: ["text"] },
}

function sniff(buf: Uint8Array): FileKind | "amr" | "aac" | null {
  if (buf.length >= 5 && Buffer.from(buf.subarray(0, 5)).toString("latin1") === "#!AMR") return "amr"
  const kind = sniffFileKind(buf)
  if (kind) return kind
  // ADTS AAC frames start with a 12-bit sync word (0xFFF).
  if (buf.length > 1 && buf[0] === 0xff && (buf[1] & 0xf6) === 0xf0) return "aac"
  return null
}

/**
 * Validate an attachment by extension + content. Returns the canonical mime
 * type, or null when the extension is not allowed or the bytes do not match.
 */
export function resolveAttachmentMime(buf: Uint8Array, filename: string): string | null {
  const ext = path.extname(filename).slice(1).toLowerCase()
  const rule = BY_EXT[ext]
  if (!rule) return null
  const kind = sniff(buf)
  if (!kind || !rule.kinds.includes(kind)) return null
  return rule.mime
}

/** Laravel's type auto-detect for an attachment sent with the default `text` type. */
export function attachmentMessageType(mime: string): "image" | "video" | "audio" | "document" {
  if (mime.startsWith("image/")) return "image"
  if (mime.startsWith("video/")) return "video"
  // Laravel files audio under `document`; the port keeps the audio kind so
  // WhatsApp renders a voice/audio bubble instead of a file card.
  if (mime.startsWith("audio/")) return "audio"
  return "document"
}

export function extensionFor(filename: string, mime: string): string {
  const ext = path.extname(filename).slice(1).toLowerCase()
  if (ext && BY_EXT[ext]?.mime === mime) return ext
  return Object.entries(BY_EXT).find(([, r]) => r.mime === mime)?.[0] ?? "bin"
}

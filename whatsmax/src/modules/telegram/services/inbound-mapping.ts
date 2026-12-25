import type { MessageType } from "@prisma/client"
import type { TelegramFileRef, TelegramMessage, TelegramUser } from "./bot-api"

/**
 * Pure mapping from a Telegram update to the shape the inbox stores — the
 * Telegram sibling of `whatsapp-qr/services/inbound-mapping.ts`.
 *
 * Kept free of Prisma, storage and the network so the classification rules can
 * be tested directly: which Telegram field wins when several are set, what the
 * message body reads as when there is only an attachment, and which keys the
 * shared inbox bubble needs at the top level of the payload.
 *
 * `telegram-inbound.ts` composes these with the side effects (downloading the
 * file, writing the rows, broadcasting).
 */

export interface ClassifiedMessage {
  /** Plain text used for the conversation list, keyword triggers and the chatbot. */
  body: string
  type: MessageType
  /** Payload stored on the Message row, minus `stored_media` (added after download). */
  payload: Record<string, unknown>
  /** Set when the message carries a file that has to be fetched and re-hosted. */
  media: PickedMedia | null
}

export interface PickedMedia {
  fileId: string
  type: MessageType
  /** `stored_media[].type` — what the inbox bubble matches on. */
  kind: string
  /** Body text when the message has no caption of its own. */
  placeholder: string
  filename: string | null
  mimeType: string | null
}

/**
 * Telegram's media fields, in resolution order, mapped to our MessageType and
 * the `stored_media` kind. Order matters: Telegram sets several of these at once
 * (an `animation` also carries a `document`, a `video_note` also looks like a
 * `video`), and the first match is the one that describes the message best.
 */
const MEDIA_FIELDS: { field: keyof TelegramMessage; type: MessageType; kind: string }[] = [
  { field: "photo", type: "image", kind: "image" },
  { field: "sticker", type: "sticker", kind: "sticker" },
  { field: "animation", type: "video", kind: "video" },
  { field: "video_note", type: "video", kind: "video" },
  { field: "video", type: "video", kind: "video" },
  { field: "voice", type: "audio", kind: "audio" },
  { field: "audio", type: "audio", kind: "audio" },
  { field: "document", type: "document", kind: "document" },
]

/** The attachment on a Telegram message, or null when it carries none. */
export function pickMedia(message: TelegramMessage): PickedMedia | null {
  for (const { field, type, kind } of MEDIA_FIELDS) {
    const value = message[field]
    if (value == null) continue

    // `photo` is an array of renditions, smallest first — take the largest.
    if (field === "photo") {
      const sizes = Array.isArray(value) ? value : []
      const largest = sizes[sizes.length - 1]
      if (!largest?.file_id) continue
      return {
        fileId: largest.file_id,
        type,
        kind,
        placeholder: "[image]",
        filename: null,
        mimeType: "image/jpeg",
      }
    }

    const ref = value as TelegramFileRef
    if (!ref.file_id) continue
    return {
      fileId: ref.file_id,
      type,
      kind,
      placeholder: `[${kind}]`,
      filename: ref.file_name ?? null,
      mimeType: ref.mime_type ?? null,
    }
  }
  return null
}

/**
 * Classify one Telegram message.
 *
 * The payload keeps the raw message under `telegram` and mirrors the keys the
 * inbox bubble reads to the top level (`caption`, `filename`, `location`,
 * `contacts`) — that bubble is shared with WhatsApp and Meta and looks for them
 * there rather than knowing about any one provider's shape.
 */
export function classifyMessage(message: TelegramMessage): ClassifiedMessage {
  const text = typeof message.text === "string" ? message.text : ""
  const caption = typeof message.caption === "string" ? message.caption : ""
  const payload: Record<string, unknown> = { telegram: message }

  // ── Location / venue ──
  const location = message.venue?.location ?? message.location
  if (location) {
    payload.location = {
      latitude: location.latitude,
      longitude: location.longitude,
      ...(message.venue?.title ? { name: message.venue.title } : {}),
      ...(message.venue?.address ? { address: message.venue.address } : {}),
    }
    const label = message.venue?.title ?? `${location.latitude}, ${location.longitude}`
    return { body: label, type: "location", payload, media: null }
  }

  // ── Shared contact ──
  if (message.contact) {
    const name = [message.contact.first_name, message.contact.last_name]
      .filter(Boolean)
      .join(" ")
      .trim()
    payload.contacts = [
      {
        name: { formatted_name: name || message.contact.phone_number || "Contact" },
        phones: message.contact.phone_number ? [{ phone: message.contact.phone_number }] : [],
      },
    ]
    return {
      body: name || (message.contact.phone_number ?? "[contact]"),
      type: "contacts",
      payload,
      media: null,
    }
  }

  // ── Media ──
  const media = pickMedia(message)
  if (media) {
    if (caption) payload.caption = caption
    if (media.filename) payload.filename = media.filename
    if (media.mimeType) payload.mime_type = media.mimeType
    // A placeholder body keeps the conversation list readable and matches what
    // meta-inbound writes; the bubble knows `[image]` is not a caption.
    return { body: caption || media.placeholder, type: media.type, payload, media }
  }

  // ── Plain text, or something we have no renderer for ──
  if (text) return { body: text, type: "text", payload, media: null }
  if (caption) return { body: caption, type: "text", payload, media: null }
  return { body: "[unsupported message]", type: "unsupported", payload, media: null }
}

export interface ContactIdentity {
  firstName: string | null
  lastName: string | null
  username: string | null
  isGroup: boolean
}

/**
 * Who a message is from, as contact fields.
 *
 * A group's identity is the group itself (one inbox thread per chat, whoever
 * speaks in it); a private chat's is the person. Names are truncated to fit
 * `contacts.first_name` / `last_name`.
 */
export function contactIdentity(
  chat: TelegramMessage["chat"],
  from: TelegramUser | undefined
): ContactIdentity {
  const isGroup = chat.type === "group" || chat.type === "supergroup" || chat.type === "channel"
  const rawFirst = isGroup
    ? (chat.title ?? `Telegram ${chat.id}`)
    : (from?.first_name ?? chat.first_name ?? null)
  const rawLast = isGroup ? null : (from?.last_name ?? chat.last_name ?? null)

  return {
    firstName: rawFirst ? String(rawFirst).slice(0, 64) : null,
    lastName: rawLast ? String(rawLast).slice(0, 64) : null,
    username: (isGroup ? chat.username : (from?.username ?? chat.username)) ?? null,
    isGroup,
  }
}

/** File extension for a downloaded attachment, from its content type. */
export function extensionFor(kind: string, contentType: string): string {
  const ct = contentType.toLowerCase()
  if (ct.includes("jpeg") || ct.includes("jpg")) return ".jpg"
  if (ct.includes("png")) return ".png"
  if (ct.includes("gif")) return ".gif"
  if (ct.includes("webp")) return ".webp"
  if (ct.includes("mp4")) return ".mp4"
  if (ct.includes("quicktime")) return ".mov"
  if (ct.includes("mpeg") || ct.includes("mp3")) return ".mp3"
  if (ct.includes("ogg") || ct.includes("opus")) return ".ogg"
  if (ct.includes("pdf")) return ".pdf"
  if (kind === "image") return ".jpg"
  if (kind === "video") return ".mp4"
  if (kind === "audio") return ".ogg"
  return ""
}

/** Last resort: Telegram's own `file_path` usually ends in the right extension. */
export function extensionFromPath(path: string): string {
  const match = /\.([A-Za-z0-9]{1,5})$/.exec(path)
  return match ? `.${match[1].toLowerCase()}` : ""
}

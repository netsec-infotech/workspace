/**
 * Baileys message shape -> the app's { type, body, payload } triple.
 *
 * Pure and `baileys`-free: it takes the decoded `message` object as plain data,
 * so every shape can be exercised in a unit test without a socket.
 *
 * Two rules that are easy to get wrong:
 *
 *  - WhatsApp nests messages inside wrappers (`ephemeralMessage`,
 *    `viewOnceMessage`, `documentWithCaptionMessage`). Without unwrapping,
 *    a disappearing-message photo arrives as "unsupported".
 *  - The stored payload must be NORMALIZED, never the raw protobuf. Protobuf
 *    objects carry Long instances and binary blobs; putting one in a JSON
 *    column either throws or silently stores garbage.
 */

/** Matches the Prisma MessageType enum. */
export type MappedMessageType =
  | "text"
  | "template"
  | "media"
  | "interactive"
  | "reaction"
  | "image"
  | "video"
  | "document"
  | "audio"
  | "location"
  | "contacts"
  | "sticker"
  | "order"
  | "poll"
  | "event"
  | "unsupported"

type Obj = Record<string, unknown>

function asObj(value: unknown): Obj | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Obj) : null
}

function str(value: unknown): string | null {
  if (typeof value === "string") return value
  if (typeof value === "number") return String(value)
  return null
}

/** Protobuf numbers arrive as number, string, or a Long {low, high, unsigned}. */
export function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null
  if (typeof value === "string") {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  const obj = asObj(value)
  if (obj && typeof obj.low === "number" && typeof obj.high === "number") {
    // Reconstruct a 64-bit value from Long's two halves.
    return obj.high * 4294967296 + (obj.low >>> 0)
  }
  return null
}

/**
 * Strip the wrapper layers WhatsApp puts around a real message. Bounded so a
 * malformed or hostile payload cannot spin here.
 */
export function unwrapMessage(message: unknown): Obj | null {
  let current = asObj(message)
  for (let depth = 0; current && depth < 6; depth++) {
    const inner =
      asObj(current.ephemeralMessage)?.message ??
      asObj(current.viewOnceMessage)?.message ??
      asObj(current.viewOnceMessageV2)?.message ??
      asObj(current.viewOnceMessageV2Extension)?.message ??
      asObj(current.documentWithCaptionMessage)?.message ??
      asObj(current.editedMessage)?.message ??
      null
    if (!inner) return current
    current = asObj(inner)
  }
  return current
}

/** The concrete message key present on the (unwrapped) message, e.g. "imageMessage". */
export function messageKind(message: unknown): string | null {
  const unwrapped = unwrapMessage(message)
  if (!unwrapped) return null
  const keys = Object.keys(unwrapped).filter((k) => unwrapped[k] != null)
  // senderKeyDistributionMessage rides along with group messages and is never
  // the actual content.
  const meaningful = keys.filter(
    (k) => k !== "senderKeyDistributionMessage" && k !== "messageContextInfo"
  )
  return meaningful[0] ?? keys[0] ?? null
}

const KIND_TO_TYPE: Record<string, MappedMessageType> = {
  conversation: "text",
  extendedTextMessage: "text",
  imageMessage: "image",
  videoMessage: "video",
  documentMessage: "document",
  audioMessage: "audio",
  stickerMessage: "sticker",
  locationMessage: "location",
  liveLocationMessage: "location",
  contactMessage: "contacts",
  contactsArrayMessage: "contacts",
  reactionMessage: "reaction",
  pollCreationMessage: "poll",
  pollCreationMessageV2: "poll",
  pollCreationMessageV3: "poll",
  pollUpdateMessage: "poll",
  listResponseMessage: "interactive",
  buttonsResponseMessage: "interactive",
  templateButtonReplyMessage: "interactive",
  interactiveResponseMessage: "interactive",
  listMessage: "interactive",
  buttonsMessage: "interactive",
  templateMessage: "template",
  orderMessage: "order",
  eventMessage: "event",
  ptvMessage: "video",
}

export function mapBaileysType(message: unknown): MappedMessageType {
  const kind = messageKind(message)
  if (!kind) return "unsupported"
  return KIND_TO_TYPE[kind] ?? "unsupported"
}

/**
 * Best-effort plain text. Feeds keyword automations, chatbot input and the
 * conversation-list preview, so a media message falls back to its caption and
 * then to a human-readable placeholder rather than an empty string.
 */
export function extractBaileysBody(message: unknown): string | null {
  const m = unwrapMessage(message)
  if (!m) return null

  if (typeof m.conversation === "string" && m.conversation) return m.conversation

  const extended = asObj(m.extendedTextMessage)
  if (extended) return str(extended.text)

  for (const key of ["imageMessage", "videoMessage", "documentMessage", "audioMessage", "ptvMessage"]) {
    const media = asObj(m[key])
    if (media) {
      const caption = str(media.caption)
      if (caption) return caption
      const filename = str(media.fileName)
      if (filename) return filename
      return null
    }
  }

  const location = asObj(m.locationMessage) ?? asObj(m.liveLocationMessage)
  if (location) {
    const name = str(location.name) ?? str(location.address)
    if (name) return name
    const lat = toNumber(location.degreesLatitude)
    const lng = toNumber(location.degreesLongitude)
    return lat != null && lng != null ? `${lat}, ${lng}` : null
  }

  const contact = asObj(m.contactMessage)
  if (contact) return str(contact.displayName)

  const contacts = asObj(m.contactsArrayMessage)
  if (contacts) {
    const list = Array.isArray(contacts.contacts) ? contacts.contacts : []
    const names = list.map((c) => str(asObj(c)?.displayName)).filter(Boolean)
    return names.length ? names.join(", ") : str(contacts.displayName)
  }

  const reaction = asObj(m.reactionMessage)
  if (reaction) return str(reaction.text)

  const poll =
    asObj(m.pollCreationMessage) ?? asObj(m.pollCreationMessageV2) ?? asObj(m.pollCreationMessageV3)
  if (poll) return str(poll.name)

  const listResponse = asObj(m.listResponseMessage)
  if (listResponse) {
    return (
      str(listResponse.title) ??
      str(asObj(listResponse.singleSelectReply)?.selectedRowId)
    )
  }

  const buttonsResponse = asObj(m.buttonsResponseMessage)
  if (buttonsResponse) {
    return str(buttonsResponse.selectedDisplayText) ?? str(buttonsResponse.selectedButtonId)
  }

  const templateReply = asObj(m.templateButtonReplyMessage)
  if (templateReply) {
    return str(templateReply.selectedDisplayText) ?? str(templateReply.selectedId)
  }

  const sticker = asObj(m.stickerMessage)
  if (sticker) return null

  return null
}

export interface MediaDescriptor {
  mimetype: string | null
  filename: string | null
  /** Byte length as reported by WhatsApp, when present. */
  fileLength: number | null
}

/** The media sub-object of a message, if it has one. */
export function extractMediaDescriptor(message: unknown): MediaDescriptor | null {
  const m = unwrapMessage(message)
  if (!m) return null

  for (const key of [
    "imageMessage",
    "videoMessage",
    "documentMessage",
    "audioMessage",
    "stickerMessage",
    "ptvMessage",
  ]) {
    const media = asObj(m[key])
    if (media) {
      return {
        mimetype: str(media.mimetype),
        filename: str(media.fileName),
        fileLength: toNumber(media.fileLength),
      }
    }
  }
  return null
}

export interface QuotedRef {
  id: string | null
  body: string | null
}

/** The message being replied to, if any. */
export function extractQuoted(message: unknown): QuotedRef | null {
  const m = unwrapMessage(message)
  if (!m) return null

  for (const value of Object.values(m)) {
    const context = asObj(asObj(value)?.contextInfo)
    if (!context) continue
    const quotedId = str(context.stanzaId)
    const quoted = context.quotedMessage
    if (!quotedId && !quoted) continue
    return { id: quotedId, body: quoted ? extractBaileysBody(quoted) : null }
  }
  return null
}

/**
 * Normalized payload for the `messages.payload` JSON column. Keeps what the UI
 * and automations need, drops everything binary.
 */
export function buildNormalizedPayload(input: {
  message: unknown
  key: { id: string; remoteJid: string; fromMe: boolean; participant?: string | null }
  pushName?: string | null
}): Record<string, unknown> {
  const kind = messageKind(input.message)
  const m = unwrapMessage(input.message)
  const media = extractMediaDescriptor(input.message)
  const quoted = extractQuoted(input.message)

  const payload: Record<string, unknown> = {
    source: "baileys",
    message_kind: kind,
    key: {
      id: input.key.id,
      remote_jid: input.key.remoteJid,
      from_me: input.key.fromMe,
      participant: input.key.participant ?? null,
    },
    push_name: input.pushName ?? null,
    text: extractBaileysBody(input.message),
  }

  if (media) {
    payload.media = {
      mime_type: media.mimetype,
      filename: media.filename,
      file_length: media.fileLength,
    }
  }
  if (quoted && (quoted.id || quoted.body)) payload.quoted = quoted

  const location = asObj(m?.locationMessage) ?? asObj(m?.liveLocationMessage)
  if (location) {
    payload.location = {
      latitude: toNumber(location.degreesLatitude),
      longitude: toNumber(location.degreesLongitude),
      name: str(location.name),
      address: str(location.address),
    }
  }

  const reaction = asObj(m?.reactionMessage)
  if (reaction) {
    payload.reaction = {
      emoji: str(reaction.text),
      target_id: str(asObj(reaction.key)?.id),
    }
  }

  const poll =
    asObj(m?.pollCreationMessage) ??
    asObj(m?.pollCreationMessageV2) ??
    asObj(m?.pollCreationMessageV3)
  if (poll) {
    const options = Array.isArray(poll.options) ? poll.options : []
    payload.poll = {
      name: str(poll.name),
      options: options.map((o) => str(asObj(o)?.optionName)).filter(Boolean),
    }
  }

  const contact = asObj(m?.contactMessage)
  if (contact) {
    payload.contacts = [{ name: str(contact.displayName), vcard: str(contact.vcard) }]
  }
  const contactsArray = asObj(m?.contactsArrayMessage)
  if (contactsArray && Array.isArray(contactsArray.contacts)) {
    payload.contacts = contactsArray.contacts.map((c) => ({
      name: str(asObj(c)?.displayName),
      vcard: str(asObj(c)?.vcard),
    }))
  }

  return payload
}

// ── Receipts ────────────────────────────────────────────────────────────────

/** Baileys WAMessageStatus. */
export const BaileysStatus = {
  ERROR: 0,
  PENDING: 1,
  SERVER_ACK: 2,
  DELIVERY_ACK: 3,
  READ: 4,
  PLAYED: 5,
} as const

export type MappedStatus = "queued" | "sent" | "delivered" | "read" | "failed"

/**
 * Baileys status enum -> the app's MessageStatus.
 *
 * Note the off-by-one trap: Baileys' enum starts at ERROR = 0, so SERVER_ACK is
 * 2 and DELIVERY_ACK is 3 — not 1 and 2 as the wire-level names suggest.
 */
export function mapBaileysStatus(status: number | null | undefined): MappedStatus | null {
  switch (status) {
    case BaileysStatus.ERROR:
      return "failed"
    case BaileysStatus.PENDING:
      return "queued"
    case BaileysStatus.SERVER_ACK:
      return "sent"
    case BaileysStatus.DELIVERY_ACK:
      return "delivered"
    case BaileysStatus.READ:
    case BaileysStatus.PLAYED:
      return "read"
    default:
      return null
  }
}

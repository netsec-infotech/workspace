import { describe, it, expect } from "vitest"
import {
  BaileysStatus,
  buildNormalizedPayload,
  extractBaileysBody,
  extractMediaDescriptor,
  extractQuoted,
  mapBaileysStatus,
  mapBaileysType,
  messageKind,
  toNumber,
  unwrapMessage,
} from "@/modules/whatsapp-qr/services/inbound-mapping"

const key = { id: "ABC123", remoteJid: "8801700000000@s.whatsapp.net", fromMe: false }

describe("unwrapMessage", () => {
  it("unwraps the layers WhatsApp nests real messages inside", () => {
    // Without this, a disappearing-message photo arrives as "unsupported".
    const ephemeral = { ephemeralMessage: { message: { imageMessage: { caption: "hi" } } } }
    expect(mapBaileysType(ephemeral)).toBe("image")

    const viewOnce = { viewOnceMessageV2: { message: { videoMessage: { caption: "v" } } } }
    expect(mapBaileysType(viewOnce)).toBe("video")

    const docWithCaption = {
      documentWithCaptionMessage: { message: { documentMessage: { fileName: "a.pdf" } } },
    }
    expect(mapBaileysType(docWithCaption)).toBe("document")
  })

  it("stops rather than spinning on a deeply nested payload", () => {
    let nested: Record<string, unknown> = { conversation: "deep" }
    for (let i = 0; i < 50; i++) nested = { ephemeralMessage: { message: nested } }
    expect(() => unwrapMessage(nested)).not.toThrow()
  })

  it("ignores the housekeeping keys that ride along with group messages", () => {
    const groupMsg = {
      senderKeyDistributionMessage: { groupId: "x" },
      messageContextInfo: {},
      conversation: "real content",
    }
    expect(messageKind(groupMsg)).toBe("conversation")
    expect(extractBaileysBody(groupMsg)).toBe("real content")
  })
})

describe("mapBaileysType", () => {
  const cases: [string, unknown][] = [
    ["text", { conversation: "hi" }],
    ["text", { extendedTextMessage: { text: "hi" } }],
    ["image", { imageMessage: {} }],
    ["video", { videoMessage: {} }],
    ["video", { ptvMessage: {} }],
    ["document", { documentMessage: {} }],
    ["audio", { audioMessage: {} }],
    ["sticker", { stickerMessage: {} }],
    ["location", { locationMessage: {} }],
    ["location", { liveLocationMessage: {} }],
    ["contacts", { contactMessage: {} }],
    ["contacts", { contactsArrayMessage: {} }],
    ["reaction", { reactionMessage: {} }],
    ["poll", { pollCreationMessageV3: {} }],
    ["interactive", { buttonsResponseMessage: {} }],
    ["interactive", { listResponseMessage: {} }],
    ["template", { templateMessage: {} }],
    ["order", { orderMessage: {} }],
    ["event", { eventMessage: {} }],
  ]

  it.each(cases)("maps %s", (expected, message) => {
    expect(mapBaileysType(message)).toBe(expected)
  })

  it("falls back to unsupported for an unknown shape", () => {
    expect(mapBaileysType({ someFutureMessage: {} })).toBe("unsupported")
    expect(mapBaileysType(null)).toBe("unsupported")
  })

  it("only returns values the Prisma MessageType enum accepts", () => {
    const allowed = new Set([
      "text", "template", "media", "interactive", "reaction", "image", "video",
      "document", "audio", "location", "contacts", "sticker", "order", "poll",
      "event", "unsupported",
    ])
    for (const [, message] of cases) expect(allowed.has(mapBaileysType(message))).toBe(true)
  })
})

describe("extractBaileysBody", () => {
  it("prefers text, then caption, then filename", () => {
    expect(extractBaileysBody({ conversation: "plain" })).toBe("plain")
    expect(extractBaileysBody({ extendedTextMessage: { text: "extended" } })).toBe("extended")
    expect(extractBaileysBody({ imageMessage: { caption: "a photo" } })).toBe("a photo")
    expect(extractBaileysBody({ documentMessage: { fileName: "report.pdf" } })).toBe("report.pdf")
  })

  it("reads interactive replies, which is what keyword automations match on", () => {
    expect(
      extractBaileysBody({ buttonsResponseMessage: { selectedDisplayText: "Yes please" } })
    ).toBe("Yes please")
    expect(
      extractBaileysBody({ templateButtonReplyMessage: { selectedDisplayText: "Option A" } })
    ).toBe("Option A")
    expect(
      extractBaileysBody({ listResponseMessage: { title: "Large" } })
    ).toBe("Large")
  })

  it("describes a location by name, else by coordinates", () => {
    expect(extractBaileysBody({ locationMessage: { name: "Office" } })).toBe("Office")
    expect(
      extractBaileysBody({ locationMessage: { degreesLatitude: 23.8, degreesLongitude: 90.4 } })
    ).toBe("23.8, 90.4")
  })

  it("returns null when there is genuinely no text", () => {
    expect(extractBaileysBody({ stickerMessage: {} })).toBeNull()
    expect(extractBaileysBody({ imageMessage: {} })).toBeNull()
    expect(extractBaileysBody(null)).toBeNull()
  })
})

describe("toNumber", () => {
  it("decodes protobuf Long objects, not just numbers", () => {
    // messageTimestamp arrives as a Long; treating it as a number silently
    // yields NaN and a message dated 1970.
    expect(toNumber(1735689600)).toBe(1735689600)
    expect(toNumber("1735689600")).toBe(1735689600)
    expect(toNumber({ low: 1735689600, high: 0, unsigned: true })).toBe(1735689600)
    expect(toNumber(null)).toBeNull()
    expect(toNumber({})).toBeNull()
  })
})

describe("media and quotes", () => {
  it("reads the media descriptor off any media message", () => {
    const d = extractMediaDescriptor({
      imageMessage: { mimetype: "image/jpeg", fileName: "p.jpg", fileLength: { low: 2048, high: 0 } },
    })
    expect(d).toEqual({ mimetype: "image/jpeg", filename: "p.jpg", fileLength: 2048 })
    expect(extractMediaDescriptor({ conversation: "no media" })).toBeNull()
  })

  it("extracts the quoted message a reply points at", () => {
    const quoted = extractQuoted({
      extendedTextMessage: {
        text: "replying",
        contextInfo: { stanzaId: "ORIG1", quotedMessage: { conversation: "original" } },
      },
    })
    expect(quoted).toEqual({ id: "ORIG1", body: "original" })
  })
})

describe("buildNormalizedPayload", () => {
  it("stores normalized data, never the raw protobuf", () => {
    const payload = buildNormalizedPayload({
      message: { imageMessage: { caption: "hi", mimetype: "image/jpeg", fileLength: 100 } },
      key,
      pushName: "Alice",
    })
    expect(payload.source).toBe("baileys")
    expect(payload.message_kind).toBe("imageMessage")
    expect(payload.text).toBe("hi")
    expect(payload.media).toMatchObject({ mime_type: "image/jpeg", file_length: 100 })
    // Must survive a JSON column round-trip — Longs and binary would not.
    expect(() => JSON.parse(JSON.stringify(payload))).not.toThrow()
  })

  it("captures location, reaction, poll and contact detail", () => {
    const location = buildNormalizedPayload({
      message: { locationMessage: { degreesLatitude: 1.5, degreesLongitude: 2.5, name: "Here" } },
      key,
    })
    expect(location.location).toMatchObject({ latitude: 1.5, longitude: 2.5, name: "Here" })

    const reaction = buildNormalizedPayload({
      message: { reactionMessage: { text: "👍", key: { id: "TARGET" } } },
      key,
    })
    expect(reaction.reaction).toEqual({ emoji: "👍", target_id: "TARGET" })

    const poll = buildNormalizedPayload({
      message: {
        pollCreationMessageV3: { name: "Lunch?", options: [{ optionName: "Yes" }, { optionName: "No" }] },
      },
      key,
    })
    expect(poll.poll).toEqual({ name: "Lunch?", options: ["Yes", "No"] })

    const contacts = buildNormalizedPayload({
      message: { contactMessage: { displayName: "Bob", vcard: "BEGIN:VCARD" } },
      key,
    })
    expect(contacts.contacts).toEqual([{ name: "Bob", vcard: "BEGIN:VCARD" }])
  })
})

describe("mapBaileysStatus", () => {
  it("uses Baileys' own numbering, which starts at ERROR = 0", () => {
    // The off-by-one trap: SERVER_ACK is 2 and DELIVERY_ACK is 3, not 1 and 2.
    expect(mapBaileysStatus(BaileysStatus.ERROR)).toBe("failed")
    expect(mapBaileysStatus(BaileysStatus.PENDING)).toBe("queued")
    expect(mapBaileysStatus(BaileysStatus.SERVER_ACK)).toBe("sent")
    expect(mapBaileysStatus(BaileysStatus.DELIVERY_ACK)).toBe("delivered")
    expect(mapBaileysStatus(BaileysStatus.READ)).toBe("read")
    expect(mapBaileysStatus(BaileysStatus.PLAYED)).toBe("read")
  })

  it("returns null for an unknown status rather than guessing", () => {
    expect(mapBaileysStatus(99)).toBeNull()
    expect(mapBaileysStatus(null)).toBeNull()
    expect(mapBaileysStatus(undefined)).toBeNull()
  })
})

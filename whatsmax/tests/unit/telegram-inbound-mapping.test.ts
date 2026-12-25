import { describe, it, expect } from "vitest"
import {
  classifyMessage,
  contactIdentity,
  extensionFor,
  extensionFromPath,
  pickMedia,
} from "@/modules/telegram/services/inbound-mapping"
import type { TelegramMessage } from "@/modules/telegram/services/bot-api"

/**
 * The inbound mapping is where a Telegram update becomes an inbox message, and
 * the failure modes are all silent: the wrong field wins and a voice note is
 * filed as a document, the payload misses the key the shared bubble reads and
 * the media renders as an empty box, a group thread takes the name of whoever
 * happened to speak first.
 */

function msg(overrides: Partial<TelegramMessage>): TelegramMessage {
  return {
    message_id: 1,
    chat: { id: 4242, type: "private", first_name: "Ada" },
    from: { id: 99, first_name: "Ada" },
    date: 1_700_000_000,
    ...overrides,
  }
}

describe("classifyMessage — text", () => {
  it("keeps the text as the body", () => {
    const result = classifyMessage(msg({ text: "hello there" }))
    expect(result.type).toBe("text")
    expect(result.body).toBe("hello there")
    expect(result.media).toBeNull()
  })

  it("keeps the raw message under `telegram` so nothing is lost", () => {
    const result = classifyMessage(msg({ text: "hi" }))
    expect((result.payload.telegram as TelegramMessage).message_id).toBe(1)
  })

  it("marks a message with nothing renderable as unsupported rather than empty", () => {
    // An empty body would show as a blank bubble and give the chatbot nothing
    // to answer; `unsupported` has its own renderer.
    const result = classifyMessage(msg({}))
    expect(result.type).toBe("unsupported")
    expect(result.body).toBe("[unsupported message]")
  })
})

describe("classifyMessage — media", () => {
  it("takes the largest rendition of a photo", () => {
    // Telegram orders photo sizes smallest-first; picking [0] would re-host a
    // thumbnail and the inbox would show a blurry image.
    const result = classifyMessage(
      msg({
        photo: [
          { file_id: "small", width: 90 },
          { file_id: "medium", width: 320 },
          { file_id: "large", width: 1280 },
        ],
      })
    )
    expect(result.media?.fileId).toBe("large")
    expect(result.type).toBe("image")
  })

  it("uses the caption as the body, and a placeholder when there is none", () => {
    const withCaption = classifyMessage(
      msg({ photo: [{ file_id: "p" }], caption: "the receipt" })
    )
    expect(withCaption.body).toBe("the receipt")
    expect(withCaption.payload.caption).toBe("the receipt")

    const without = classifyMessage(msg({ photo: [{ file_id: "p" }] }))
    expect(without.body).toBe("[image]")
    expect(without.payload.caption).toBeUndefined()
  })

  it("prefers the specific field when Telegram sets several", () => {
    // An animation also carries a document; a video note also looks like a
    // video. First match wins, and the order is what encodes that.
    const animation = classifyMessage(
      msg({
        animation: { file_id: "anim" },
        document: { file_id: "doc", file_name: "a.gif" },
      })
    )
    expect(animation.media?.fileId).toBe("anim")
    expect(animation.type).toBe("video")

    const voice = classifyMessage(msg({ voice: { file_id: "v" }, audio: { file_id: "a" } }))
    expect(voice.media?.fileId).toBe("v")
    expect(voice.type).toBe("audio")
  })

  it("carries the document filename and mime type to the top level", () => {
    // The inbox bubble reads `payload.filename` — nested under `telegram` it
    // would render the download with no name.
    const result = classifyMessage(
      msg({ document: { file_id: "d", file_name: "invoice.pdf", mime_type: "application/pdf" } })
    )
    expect(result.type).toBe("document")
    expect(result.payload.filename).toBe("invoice.pdf")
    expect(result.payload.mime_type).toBe("application/pdf")
    expect(result.body).toBe("[document]")
  })

  it("maps a sticker to its own type and kind", () => {
    const result = classifyMessage(msg({ sticker: { file_id: "s", emoji: "🎉" } }))
    expect(result.type).toBe("sticker")
    // `stored_media[].type` must equal what the bubble looks up for a sticker.
    expect(result.media?.kind).toBe("sticker")
  })

  it("ignores a media field with no file_id", () => {
    const result = classifyMessage(msg({ text: "hi", document: {} as never }))
    expect(result.media).toBeNull()
    expect(result.type).toBe("text")
  })
})

describe("classifyMessage — location and contacts", () => {
  it("mirrors a location to the top level in the shape the bubble reads", () => {
    const result = classifyMessage(msg({ location: { latitude: 23.8, longitude: 90.4 } }))
    expect(result.type).toBe("location")
    expect(result.payload.location).toEqual({ latitude: 23.8, longitude: 90.4 })
    expect(result.body).toBe("23.8, 90.4")
  })

  it("prefers the venue name and address over bare coordinates", () => {
    const result = classifyMessage(
      msg({
        venue: {
          title: "Head Office",
          address: "12 Main St",
          location: { latitude: 1, longitude: 2 },
        },
      })
    )
    expect(result.body).toBe("Head Office")
    expect(result.payload.location).toEqual({
      latitude: 1,
      longitude: 2,
      name: "Head Office",
      address: "12 Main St",
    })
  })

  it("normalizes a shared contact to the WhatsApp contacts shape", () => {
    const result = classifyMessage(
      msg({ contact: { first_name: "Grace", last_name: "Hopper", phone_number: "+15550001" } })
    )
    expect(result.type).toBe("contacts")
    expect(result.body).toBe("Grace Hopper")
    expect(result.payload.contacts).toEqual([
      { name: { formatted_name: "Grace Hopper" }, phones: [{ phone: "+15550001" }] },
    ])
  })

  it("falls back to the phone number when a shared contact has no name", () => {
    const result = classifyMessage(msg({ contact: { phone_number: "+15550002" } }))
    expect(result.body).toBe("+15550002")
  })
})

describe("contactIdentity", () => {
  it("uses the sender for a private chat", () => {
    const id = contactIdentity(
      { id: 1, type: "private" },
      { id: 9, first_name: "Ada", last_name: "Lovelace", username: "ada" }
    )
    expect(id).toEqual({
      firstName: "Ada",
      lastName: "Lovelace",
      username: "ada",
      isGroup: false,
    })
  })

  it("uses the group itself, not whoever spoke", () => {
    // One inbox thread per chat: naming it after the first speaker would make
    // the thread look like a DM from that person.
    const id = contactIdentity(
      { id: -100, type: "supergroup", title: "Support Room" },
      { id: 9, first_name: "Ada", last_name: "Lovelace" }
    )
    expect(id.firstName).toBe("Support Room")
    expect(id.lastName).toBeNull()
    expect(id.isGroup).toBe(true)
  })

  it("falls back to the chat when the update carries no sender", () => {
    const id = contactIdentity({ id: 7, type: "private", first_name: "Solo" }, undefined)
    expect(id.firstName).toBe("Solo")
  })

  it("names an untitled group rather than leaving the contact blank", () => {
    const id = contactIdentity({ id: -5, type: "group" }, undefined)
    expect(id.firstName).toBe("Telegram -5")
  })

  it("truncates names to what the contacts columns accept", () => {
    const id = contactIdentity({ id: 1, type: "private" }, { id: 2, first_name: "x".repeat(200) })
    expect(id.firstName).toHaveLength(64)
  })
})

describe("pickMedia", () => {
  it("returns null for a message with no attachment", () => {
    expect(pickMedia(msg({ text: "hi" }))).toBeNull()
  })

  it("defaults a photo's mime type, which Telegram does not send", () => {
    expect(pickMedia(msg({ photo: [{ file_id: "p" }] }))?.mimeType).toBe("image/jpeg")
  })
})

describe("file extensions", () => {
  it("maps the content types Telegram actually returns", () => {
    expect(extensionFor("image", "image/jpeg")).toBe(".jpg")
    expect(extensionFor("image", "image/webp")).toBe(".webp")
    expect(extensionFor("audio", "audio/ogg; codecs=opus")).toBe(".ogg")
    expect(extensionFor("video", "video/mp4")).toBe(".mp4")
    expect(extensionFor("document", "application/pdf")).toBe(".pdf")
  })

  it("falls back to the kind when the content type says nothing useful", () => {
    expect(extensionFor("image", "application/octet-stream")).toBe(".jpg")
    expect(extensionFor("video", "application/octet-stream")).toBe(".mp4")
    expect(extensionFor("document", "application/octet-stream")).toBe("")
  })

  it("reads the extension off Telegram's own file path as a last resort", () => {
    expect(extensionFromPath("voice/file_12.oga")).toBe(".oga")
    expect(extensionFromPath("photos/file_3")).toBe("")
  })
})

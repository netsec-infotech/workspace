import { describe, it, expect } from "vitest"
import { env } from "@/lib/env"
import {
  TelegramApiError,
  TelegramBot,
  botIdFromToken,
  looksLikeBotToken,
  redactToken,
} from "@/modules/telegram/services/bot-api"
import {
  absoluteMediaUrl,
  outboundFilename,
  telegramCanFetch,
} from "@/modules/telegram/services/outbound-media"
import { telegramWebhookUrl } from "@/modules/telegram/services/telegram-connect"

/**
 * The Telegram credential is unusual: the bot token is both the secret AND part
 * of every request URL, so the two things most worth pinning down are that a
 * malformed token never reaches the network and that a real one never reaches a
 * log line. The rest covers the send-path decisions the driver makes before it
 * can talk to anyone.
 */

const VALID = "123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw"

describe("looksLikeBotToken", () => {
  it("accepts a real @BotFather token", () => {
    expect(looksLikeBotToken(VALID)).toBe(true)
    expect(looksLikeBotToken(`  ${VALID}  `)).toBe(true)
  })

  it("rejects the shapes people actually paste by mistake", () => {
    expect(looksLikeBotToken("")).toBe(false)
    expect(looksLikeBotToken("AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw")).toBe(false) // secret only
    expect(looksLikeBotToken("123456789")).toBe(false) // bot id only
    expect(looksLikeBotToken("@mybot")).toBe(false) // the handle
    expect(looksLikeBotToken("123456789:short")).toBe(false)
    expect(looksLikeBotToken("notanid:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw")).toBe(false)
  })

  it("rejects a token carrying characters that would change the request URL", () => {
    expect(looksLikeBotToken("123456789:AAH/../../getUpdates0K5PALDsaw")).toBe(false)
    expect(looksLikeBotToken("123456789:AAHdqTcvCH1vGWJxfSeof?x=0K5PAL")).toBe(false)
  })
})

describe("botIdFromToken", () => {
  it("reads the numeric bot id", () => {
    expect(botIdFromToken(VALID)).toBe("123456789")
  })

  it("returns null when there is no numeric id to read", () => {
    expect(botIdFromToken("nope")).toBeNull()
    expect(botIdFromToken("")).toBeNull()
  })
})

describe("redactToken", () => {
  it("scrubs the whole token from a message", () => {
    const leaked = `Bad Request at https://api.telegram.org/bot${VALID}/sendMessage`
    const safe = redactToken(leaked, VALID)
    expect(safe).not.toContain(VALID)
    expect(safe).toContain("<redacted>")
  })

  it("scrubs the secret half even when the bot id is not attached", () => {
    // Telegram sometimes echoes only part of the URL; the secret half alone is
    // still enough to take over the bot.
    const secret = VALID.split(":")[1]
    expect(redactToken(`token ${secret} rejected`, VALID)).not.toContain(secret)
  })

  it("leaves the message alone when there is no token to redact", () => {
    expect(redactToken("plain error", "")).toBe("plain error")
  })
})

describe("TelegramApiError", () => {
  it("carries the Bot API error code and retry hint", () => {
    const err = new TelegramApiError("sendMessage", 429, "Too Many Requests", 17)
    expect(err.code).toBe(429)
    expect(err.retryAfter).toBe(17)
    expect(err.method).toBe("sendMessage")
    expect(err).toBeInstanceOf(Error)
  })
})

describe("TelegramBot.mediaMethod", () => {
  it("maps each message type to its Bot API method and form field", () => {
    expect(TelegramBot.mediaMethod("image")).toEqual({ method: "sendPhoto", field: "photo" })
    expect(TelegramBot.mediaMethod("video")).toEqual({ method: "sendVideo", field: "video" })
    expect(TelegramBot.mediaMethod("audio")).toEqual({ method: "sendAudio", field: "audio" })
    expect(TelegramBot.mediaMethod("document")).toEqual({
      method: "sendDocument",
      field: "document",
    })
  })

  it("falls back to sendDocument for anything unrecognised", () => {
    // Better to deliver an unknown attachment as a file than to fail the send.
    expect(TelegramBot.mediaMethod("bananas").method).toBe("sendDocument")
  })
})

describe("telegramCanFetch", () => {
  it("accepts a public HTTPS URL", () => {
    expect(telegramCanFetch("https://cdn.example.com/a.jpg")).toBe(true)
  })

  it("rejects plain HTTP — Telegram will not fetch it", () => {
    expect(telegramCanFetch("http://cdn.example.com/a.jpg")).toBe(false)
  })

  it("rejects the addresses a self-hosted install serves media from", () => {
    // These are reachable from our own process and from nowhere else, so the
    // driver has to upload the bytes instead of handing over the URL.
    expect(telegramCanFetch("https://localhost:3000/uploads/a.jpg")).toBe(false)
    expect(telegramCanFetch("https://127.0.0.1/uploads/a.jpg")).toBe(false)
    expect(telegramCanFetch("https://10.0.0.5/a.jpg")).toBe(false)
    expect(telegramCanFetch("https://192.168.1.20/a.jpg")).toBe(false)
    expect(telegramCanFetch("https://172.16.4.1/a.jpg")).toBe(false)
    expect(telegramCanFetch("https://172.31.255.1/a.jpg")).toBe(false)
    expect(telegramCanFetch("https://169.254.169.254/a.jpg")).toBe(false)
    expect(telegramCanFetch("https://app.local/a.jpg")).toBe(false)
  })

  it("does not mistake a public 172.x address for a private one", () => {
    // Only 172.16–172.31 are private; 172.32 is ordinary public space.
    expect(telegramCanFetch("https://172.32.0.1/a.jpg")).toBe(true)
    expect(telegramCanFetch("https://172.15.0.1/a.jpg")).toBe(true)
  })

  it("rejects a value that is not a URL at all", () => {
    expect(telegramCanFetch("uploads/inbox/1.jpg")).toBe(false)
    expect(telegramCanFetch("")).toBe(false)
  })
})

describe("absoluteMediaUrl", () => {
  const base = env.appUrl.replace(/\/+$/, "")

  it("leaves an absolute URL alone", () => {
    expect(absoluteMediaUrl("https://cdn.example.com/a.jpg")).toBe("https://cdn.example.com/a.jpg")
  })

  it("resolves a stored relative path against APP_URL", () => {
    expect(absoluteMediaUrl("/uploads/inbox/1.jpg")).toBe(`${base}/uploads/inbox/1.jpg`)
    expect(absoluteMediaUrl("uploads/inbox/1.jpg")).toBe(`${base}/uploads/inbox/1.jpg`)
  })
})

describe("outboundFilename", () => {
  it("uses the URL basename without its query string", () => {
    expect(outboundFilename("https://x.test/files/report.pdf?sig=abc", "document")).toBe(
      "report.pdf"
    )
  })

  it("falls back to a typed default when the URL has no basename", () => {
    expect(outboundFilename("https://x.test/", "image")).toBe("image.jpg")
    expect(outboundFilename("https://x.test/", "video")).toBe("video.mp4")
  })
})

describe("telegramWebhookUrl", () => {
  it("builds the callback the route actually serves", () => {
    const base = env.appUrl.replace(/\/+$/, "")
    expect(telegramWebhookUrl("abc123")).toBe(`${base}/api/webhooks/telegram/abc123`)
  })
})

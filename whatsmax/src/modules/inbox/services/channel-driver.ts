import { decryptJson } from "@/lib/crypto"
import { CloudApi, GRAPH_BASE } from "@/modules/whatsapp/services/cloud-api"
import { TelegramBot } from "@/modules/telegram/services/bot-api"
import {
  absoluteMediaUrl,
  readMediaBytes,
  telegramCanFetch,
} from "@/modules/telegram/services/outbound-media"
import { WechatOa, describeError, wechatMediaKind } from "@/modules/wechat/services/wechat-api"

/**
 * Outbound channel drivers. Each driver sends a message via the channel's
 * provider API and returns the provider message id. Ports the Laravel
 * ChannelManager + WhatsappDriver / MessengerDriver / InstagramDriver send paths.
 *
 * Supported message kinds per channel:
 *  - whatsapp:  text, template (payload is normalized to Meta send-shape),
 *               interactive, image/video/document/audio (media_id or link,
 *               caption + filename), location. Sends route through the
 *               conversation's ChannelAccount phone number (CloudApi
 *               forChannelAccount → forPhoneNumber → forWorkspace fallback).
 *  - messenger: text; image attachment with caption sent as a follow-up text.
 *  - instagram: text; image attachment with caption follow-up. Falls back to
 *               the Page /me/messages endpoint for Facebook-Login (Meta TEST)
 *               connections.
 *  - telegram:  text, image/video/document/audio (by public URL, else the bytes
 *               are streamed to Telegram), location. Templates and interactive
 *               payloads have no Bot API equivalent and degrade to their text.
 *  - wechat:    text (split to WeChat's per-message byte limit), image/video/
 *               audio (uploaded to WeChat first — there is no send-by-URL form),
 *               document and location as a link card / text. Everything goes out
 *               as a customer-service message, which WeChat only delivers inside
 *               48 hours of the customer's last message.
 */

export type OutboundKind =
  | "text"
  | "template"
  | "interactive"
  | "image"
  | "video"
  | "document"
  | "audio"
  | "location"

export interface SendChannelAccount {
  id?: number
  workspace_id?: number | null
  channel: string
  phone_number_id: string | null
  credentials: string | null
  meta_json?: unknown
}

export interface SendArgs {
  channelAccount: SendChannelAccount
  /** Contact phone (whatsapp) or external_thread_id / PSID (messenger, instagram). */
  to: string
  /** Message kind — one of OutboundKind (plain string kept for caller compatibility). */
  type: string
  body: string | null
  /**
   * Kind-specific payload:
   *  - template:    { template: { name, language, components } } or the template object itself
   *  - interactive: { interactive: {...} } or the interactive object itself
   *  - media:       { media_id?, link?|url?|preview_url?, caption?, filename? }
   *  - location:    { location: { latitude, longitude, name?, address? } } or the object itself
   */
  payload?: unknown
}

export interface ChannelDriver {
  send(args: SendArgs): Promise<string>
}

type P = Record<string, unknown>

function creds(account: SendChannelAccount): Record<string, string> {
  return decryptJson<Record<string, string>>(account.credentials) ?? {}
}

function asObject(value: unknown): P {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as P) : {}
}

function str(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : String(value)
}

// ---------------------------------------------------------------------------
// WhatsApp
// ---------------------------------------------------------------------------

/**
 * Normalize a template reference to the Meta send payload. Accepts either
 * `payload.template` or the template object itself; `language` may be a bare
 * code or `{ code }`; components may be send-shape (parameters) or the
 * canonical Meta definition — definition-only entries (BODY text, formats,
 * `definition` blobs) are stripped, because Meta rejects them on send.
 */
function buildTemplateRef(payload: unknown): {
  name: string
  language: string
  components: P[]
} {
  const outer = asObject(payload)
  const t = asObject(outer.template ?? outer)

  const langRaw = t.language
  const language =
    typeof langRaw === "object" && langRaw !== null
      ? str((langRaw as P).code) || "en"
      : str(langRaw) || "en"

  return {
    name: str(t.name),
    language,
    components: buildTemplateComponents(t.components),
  }
}

/** Keep only valid Meta send-shape components (header/body/footer/button with parameters). */
function buildTemplateComponents(components: unknown): P[] {
  if (!Array.isArray(components)) return []
  const out: P[] = []
  for (const entry of components) {
    if (!entry || typeof entry !== "object") continue
    const comp = entry as P
    const type = str(comp.type).toLowerCase()
    const parameters = Array.isArray(comp.parameters) ? (comp.parameters as P[]) : []
    if (parameters.length === 0) continue

    if (type === "button") {
      out.push({
        type: "button",
        sub_type: str(comp.sub_type) || "quick_reply",
        index: comp.index ?? "0",
        parameters,
      })
    } else if (type === "header" || type === "body" || type === "footer") {
      out.push({ type, parameters })
    }
  }
  return out
}

const whatsappDriver: ChannelDriver = {
  async send({ channelAccount, to, type, body, payload }) {
    // Prefer the phone number tied to this conversation's channel account so
    // outbound replies go from the same number the customer wrote to.
    const client =
      (await CloudApi.forChannelAccount(channelAccount)) ??
      (channelAccount.workspace_id
        ? await CloudApi.forWorkspace(channelAccount.workspace_id)
        : null)
    if (!client) throw new Error("No active WhatsApp account for workspace.")

    const p = asObject(payload)

    switch (type) {
      case "template": {
        const tpl = buildTemplateRef(payload)
        if (!tpl.name) throw new Error("WhatsApp template name is missing.")
        const r = await client.sendTemplate(to, tpl.name, tpl.language, tpl.components)
        return r.messageId
      }
      case "interactive": {
        const interactive = asObject(p.interactive ?? p)
        const r = await client.sendInteractive(to, interactive)
        return r.messageId
      }
      case "image":
      case "video":
      case "document":
      case "audio": {
        const mediaId = str(p.media_id)
        const link = str(p.link) || str(p.url) || (mediaId ? "" : str(p.preview_url))
        if (!mediaId && !link) throw new Error("WhatsApp media message has no media_id or link.")
        const caption = type === "audio" ? null : str(p.caption) || body || null
        const filename = type === "document" ? str(p.filename) || null : null
        const r = await client.sendMedia(to, type, mediaId, caption, filename, link || null)
        return r.messageId
      }
      case "location": {
        const loc = asObject(p.location ?? p)
        const r = await client.sendLocation(
          to,
          Number(loc.latitude ?? 0),
          Number(loc.longitude ?? 0),
          str(loc.name) || null,
          str(loc.address) || null
        )
        return r.messageId
      }
      default: {
        const r = await client.sendText(to, body ?? "")
        return r.messageId
      }
    }
  },
}

// ---------------------------------------------------------------------------
// Messenger / Instagram (Meta Send API)
// ---------------------------------------------------------------------------

interface GraphSendResult {
  ok: boolean
  status: number
  json: { message_id?: string; error?: { code?: number; message?: string } }
  body: string
}

async function metaSend(url: string, token: string, payload: P): Promise<GraphSendResult> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15_000)
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
    const bodyText = await res.text()
    let json: GraphSendResult["json"] = {}
    try {
      json = bodyText ? JSON.parse(bodyText) : {}
    } catch {
      /* keep {} */
    }
    return { ok: res.ok, status: res.status, json, body: bodyText }
  } finally {
    clearTimeout(timer)
  }
}

function mediaLink(p: P): string {
  return str(p.link) || str(p.preview_url) || str(p.url)
}

const messengerDriver: ChannelDriver = {
  async send({ channelAccount, to, type, body, payload }) {
    const c = creds(channelAccount)
    const token = c.page_access_token || c.access_token || ""
    if (!token) throw new Error("Messenger page access token not configured.")

    const post = async (message: P): Promise<string> => {
      const resp = await metaSend(`${GRAPH_BASE}/me/messages`, token, {
        recipient: { id: to },
        message,
        messaging_type: "RESPONSE",
      })
      if (!resp.ok) throw new Error(`Messenger send failed: ${resp.body}`)
      return str(resp.json.message_id)
    }

    const p = asObject(payload)
    const imageUrl = mediaLink(p)

    // Image messages (e.g. shared products): send the photo as an attachment,
    // then the caption as a follow-up — a Messenger attachment carries no text.
    if (type === "image" && imageUrl) {
      const messageId = await post({
        attachment: { type: "image", payload: { url: imageUrl, is_reusable: true } },
      })
      if (body) await post({ text: body })
      return messageId
    }

    return post({ text: body ?? "" })
  },
}

const instagramDriver: ChannelDriver = {
  async send({ channelAccount, to, type, body, payload }) {
    const c = creds(channelAccount)
    const token = c.access_token || c.page_access_token || ""
    const igAccountId = c.instagram_account_id || ""
    if (!token) throw new Error("Instagram credentials not configured.")

    const post = async (messageObj: P): Promise<string> => {
      const sendPayload: P = {
        recipient: { id: to },
        message: messageObj,
        messaging_type: "RESPONSE",
      }

      // Primary: the IG account messages endpoint.
      let primaryCode: number | undefined
      if (igAccountId) {
        const resp = await metaSend(`${GRAPH_BASE}/${igAccountId}/messages`, token, sendPayload)
        if (resp.ok) return str(resp.json.message_id)
        primaryCode = resp.json.error?.code
        console.warn("[instagram] send failed", {
          igAccountId,
          recipient: to,
          errorCode: primaryCode,
          error: resp.json.error?.message ?? resp.body.slice(0, 300),
        })
      }

      // Fallback: Facebook-Login based connections (Meta TEST accounts) send
      // Instagram DMs through the linked Page's /me/messages endpoint.
      const fallback = await metaSend(`${GRAPH_BASE}/me/messages`, token, sendPayload)
      if (fallback.ok) return str(fallback.json.message_id)

      const fbCode = fallback.json.error?.code
      const fbMsg = fallback.json.error?.message ?? fallback.body

      // (#3) = the app / page token lacks the capability for this call — the
      // `instagram_manage_messages` permission is missing.
      if (primaryCode === 3 || fbCode === 3) {
        throw new Error(
          'Instagram send failed: your Meta app is missing the "instagram_manage_messages" permission. ' +
            "Add it to your Instagram embedded-signup (Social) configuration, get Advanced Access approved, " +
            "set the app to Live, then reconnect the Instagram account."
        )
      }

      throw new Error(`Instagram send failed: ${fbMsg}`)
    }

    const p = asObject(payload)
    const imageUrl = mediaLink(p)

    // Image messages: attachment first, caption as a follow-up text message.
    if (type === "image" && imageUrl) {
      const messageId = await post({
        attachment: { type: "image", payload: { url: imageUrl, is_reusable: true } },
      })
      if (body) await post({ text: body })
      return messageId
    }

    return post({ text: body ?? "" })
  },
}


// ---------------------------------------------------------------------------
// Telegram (Bot API)
// ---------------------------------------------------------------------------

const telegramDriver: ChannelDriver = {
  async send({ channelAccount, to, type, body, payload }) {
    const token = creds(channelAccount).bot_token ?? ""
    if (!token) throw new Error("Telegram bot token is not configured for this account.")
    // `to` is the Telegram chat id, stored as the conversation's
    // external_thread_id. A bot cannot address a chat it has never seen.
    if (!to) throw new Error("This Telegram conversation has no chat id.")

    const bot = new TelegramBot(token)
    const p = asObject(payload)

    switch (type) {
      case "location": {
        const loc = asObject(p.location ?? p)
        const sent = await bot.sendLocation(to, Number(loc.latitude ?? 0), Number(loc.longitude ?? 0))
        return String(sent.message_id)
      }
      case "image":
      case "video":
      case "document":
      case "audio": {
        const caption = str(p.caption) || body || null
        const ref = str(p.link) || str(p.url) || str(p.preview_url)
        if (!ref) throw new Error("Telegram media message has no file URL.")
        const url = absoluteMediaUrl(ref)

        // Cheapest path: let Telegram fetch the file itself.
        if (telegramCanFetch(url)) {
          try {
            const sent = await bot.sendMediaByRef(to, type, url, caption)
            return String(sent.message_id)
          } catch (err) {
            // Telegram could not reach or accept the URL (private host behind a
            // public DNS name, redirect, unusual content type) — upload instead
            // rather than failing a send whose bytes we hold.
            console.warn("[telegram] URL send failed, retrying as upload:", (err as Error).message)
          }
        }

        const file = await readMediaBytes(url, type, {
          filename: str(p.filename) || undefined,
          mimeType: str(p.mime_type) || undefined,
        })
        const sent = await bot.sendMediaBytes(to, type, file, caption)
        return String(sent.message_id)
      }
      default: {
        // `template` / `interactive` reach here on a channel that has neither.
        // Sending the rendered body keeps the reply useful instead of erroring;
        // the registry already reports supportsTemplates: false, so the UI does
        // not offer them for Telegram in the first place.
        const text = (body ?? "").trim()
        if (!text) throw new Error("A Telegram message cannot be empty.")
        const sent = await bot.sendMessage(to, text)
        return String(sent.message_id)
      }
    }
  },
}

// ---------------------------------------------------------------------------
// WeChat Official Account (customer-service messages)
// ---------------------------------------------------------------------------

/**
 * WeChat rejects a customer-service text over 2048 bytes (errcode 45002), and a
 * chatbot answer easily passes that. Split on a byte budget rather than a
 * character count, because one Chinese character is three UTF-8 bytes; prefer a
 * line or sentence break inside the last fifth of a chunk so the split lands
 * somewhere a reader would not notice.
 */
export function chunkWechatText(text: string, maxBytes = 1800): string[] {
  const chunks: string[] = []
  let rest = text

  while (Buffer.byteLength(rest, "utf8") > maxBytes) {
    // Walk back from the byte budget to a whole character.
    let cut = rest.length
    while (Buffer.byteLength(rest.slice(0, cut), "utf8") > maxBytes) cut--

    const window = rest.slice(0, cut)
    const softFrom = Math.floor(cut * 0.8)
    const breakAt = Math.max(
      window.lastIndexOf("\n", cut),
      window.lastIndexOf("。", cut),
      window.lastIndexOf(". ", cut),
      window.lastIndexOf(" ", cut)
    )
    const end = breakAt >= softFrom ? breakAt + 1 : cut

    chunks.push(rest.slice(0, end).trim())
    rest = rest.slice(end)
  }

  if (rest.trim()) chunks.push(rest.trim())
  return chunks.length > 0 ? chunks : [""]
}

function wechatClient(account: SendChannelAccount): WechatOa {
  const c = creds(account)
  if (!c.app_id || !c.app_secret) {
    throw new Error("WeChat AppID / AppSecret are not configured for this account.")
  }
  return new WechatOa({ appId: c.app_id, appSecret: c.app_secret })
}

const wechatDriver: ChannelDriver = {
  async send({ channelAccount, to, type, body, payload }) {
    // `to` is the customer's OpenID, stored as the conversation's
    // external_thread_id by wechat-inbound.
    if (!to) throw new Error("This WeChat conversation has no OpenID to reply to.")

    const oa = wechatClient(channelAccount)
    const p = asObject(payload)

    // WeChat returns no message id for a customer-service send, so the id below
    // is ours. It is still unique per send, which keeps the messages table's
    // provider_message_id useful for correlating logs.
    const localId = `wechat:${to}:${Date.now()}`

    /** Upload a stored file to WeChat and return its temporary media_id. */
    const upload = async (
      kind: "image" | "voice" | "video",
      fallbackType: string
    ): Promise<string> => {
      const ref = str(p.link) || str(p.url) || str(p.preview_url)
      if (!ref) throw new Error("WeChat media message has no file URL.")
      const file = await readMediaBytes(absoluteMediaUrl(ref), fallbackType, {
        filename: str(p.filename) || undefined,
        mimeType: str(p.mime_type) || undefined,
      })
      // Trust the bytes over the caller's label: WeChat refuses an upload whose
      // declared type and content disagree.
      const detected = wechatMediaKind(file.contentType)
      const mediaType = detected.type === "thumb" ? kind : detected.type
      const filename = file.filename.includes(".")
        ? file.filename
        : `${file.filename}${detected.ext}`
      return oa.uploadMedia(mediaType, file.bytes, filename, file.contentType)
    }

    try {
      switch (type) {
        case "image": {
          const mediaId = await upload("image", "image")
          await oa.sendImage(to, mediaId)
          // A WeChat image carries no caption, so the caption follows as text —
          // the same shape the Messenger driver uses.
          const caption = str(p.caption) || body || ""
          if (caption.trim()) await oa.sendText(to, caption)
          return localId
        }
        case "video": {
          const mediaId = await upload("video", "video")
          await oa.sendVideo(to, mediaId, {
            title: str(p.caption) || undefined,
            description: body || undefined,
          })
          return localId
        }
        case "audio": {
          // WeChat voice messages must be AMR or MP3 and at most 60 seconds; it
          // rejects anything else, and describeError surfaces why.
          const mediaId = await upload("voice", "audio")
          await oa.sendVoice(to, mediaId)
          return localId
        }
        case "document": {
          // The customer-service API has no document type. A single-article link
          // card is the closest thing: the customer gets a tappable file link.
          const url = absoluteMediaUrl(str(p.link) || str(p.url) || str(p.preview_url))
          if (!url) throw new Error("WeChat document message has no file URL.")
          await oa.sendLink(to, {
            title: str(p.filename) || str(p.caption) || body || "File",
            description: body || "",
            url,
          })
          return localId
        }
        case "location": {
          // Outbound locations are not a customer-service message type; send the
          // coordinates as a map link so the reply still carries the information.
          const loc = asObject(p.location ?? p)
          const lat = Number(loc.latitude ?? 0)
          const lng = Number(loc.longitude ?? 0)
          const label = [str(loc.name), str(loc.address)].filter(Boolean).join(", ")
          const text = [label, `https://maps.google.com/?q=${lat},${lng}`]
            .filter(Boolean)
            .join("\n")
          await oa.sendText(to, text)
          return localId
        }
        default: {
          // `template` / `interactive` reach here on a channel that has neither;
          // the registry reports supportsTemplates: false, so the UI never offers
          // them, and sending the rendered body keeps the reply useful.
          const text = (body ?? "").trim()
          if (!text) throw new Error("A WeChat message cannot be empty.")
          for (const chunk of chunkWechatText(text)) {
            if (chunk) await oa.sendText(to, chunk)
          }
          return localId
        }
      }
    } catch (err) {
      // Turn WeChat's errcodes into something the agent reading the failed
      // message can act on — above all 45015, the closed 48-hour window.
      throw new Error(describeError(err))
    }
  },
}

// ---------------------------------------------------------------------------

const drivers: Record<string, ChannelDriver> = {
  whatsapp: whatsappDriver,
  messenger: messengerDriver,
  instagram: instagramDriver,
  telegram: telegramDriver,
  wechat: wechatDriver,
}

export function getDriver(channel: string): ChannelDriver {
  const driver = drivers[channel]
  if (!driver) {
    // SMS and email are real channels but deliver through the broadcasting
    // drivers, not this registry — name the ones that do send here so the error
    // is actionable rather than just "unknown channel".
    throw new Error(
      `No driver registered for channel "${channel}". Channels with an outbound driver: ${Object.keys(drivers).join(", ")}.`
    )
  }
  return driver
}

/**
 * Telegram Bot API client — the one place that talks to api.telegram.org.
 *
 * Shaped like `CloudApi` (WhatsApp) and the Graph helpers in
 * `meta-subscription.ts`: a thin typed wrapper that normalises Telegram's
 * `{ ok, result } | { ok: false, error_code, description }` envelope into a
 * thrown `TelegramApiError`, so callers never branch on `json.ok`.
 *
 * Two things are specific to Telegram and worth knowing before editing:
 *
 *  1. The bot token IS the credential AND part of every URL
 *     (`/bot<token>/<method>`). It must never reach a log line or an error
 *     message shown to a user, so `redactToken` scrubs it from anything that
 *     escapes this module.
 *  2. Media can be sent three ways — an existing `file_id`, a public HTTPS URL
 *     Telegram fetches itself, or a raw multipart upload. We use the URL form
 *     when the file is publicly reachable and fall back to multipart otherwise,
 *     because a self-hosted install on localhost (or private S3) serves URLs
 *     Telegram's servers cannot reach.
 */

export const TELEGRAM_API_BASE = "https://api.telegram.org"

/** Bot API request timeout. Telegram answers fast; a stuck call must not hold a worker. */
const TIMEOUT_MS = 20_000

/** Telegram refuses uploads above these sizes, so fail locally with a clear message. */
const MAX_PHOTO_BYTES = 10 * 1024 * 1024
const MAX_FILE_BYTES = 50 * 1024 * 1024

export interface TelegramUser {
  id: number
  is_bot?: boolean
  first_name?: string
  last_name?: string
  username?: string
  language_code?: string
}

export interface TelegramChat {
  id: number
  type?: string
  title?: string
  first_name?: string
  last_name?: string
  username?: string
}

export interface TelegramPhotoSize {
  file_id: string
  file_unique_id?: string
  width?: number
  height?: number
  file_size?: number
}

export interface TelegramFileRef {
  file_id: string
  file_unique_id?: string
  file_name?: string
  mime_type?: string
  file_size?: number
  duration?: number
  thumbnail?: TelegramPhotoSize
}

export interface TelegramMessage {
  message_id: number
  from?: TelegramUser
  chat: TelegramChat
  date?: number
  text?: string
  caption?: string
  photo?: TelegramPhotoSize[]
  video?: TelegramFileRef
  audio?: TelegramFileRef
  voice?: TelegramFileRef
  video_note?: TelegramFileRef
  animation?: TelegramFileRef
  document?: TelegramFileRef
  sticker?: (TelegramFileRef & { emoji?: string; is_animated?: boolean }) | undefined
  location?: { latitude: number; longitude: number }
  venue?: { title?: string; address?: string; location?: { latitude: number; longitude: number } }
  contact?: { phone_number?: string; first_name?: string; last_name?: string }
  [k: string]: unknown
}

export interface TelegramUpdate {
  update_id: number
  message?: TelegramMessage
  edited_message?: TelegramMessage
  channel_post?: TelegramMessage
  callback_query?: {
    id: string
    from?: TelegramUser
    message?: TelegramMessage
    data?: string
  }
  [k: string]: unknown
}

export interface TelegramWebhookInfo {
  url?: string
  has_custom_certificate?: boolean
  pending_update_count?: number
  ip_address?: string
  last_error_date?: number
  last_error_message?: string
  max_connections?: number
  allowed_updates?: string[]
}

export interface TelegramFile {
  file_id: string
  file_unique_id?: string
  file_size?: number
  file_path?: string
}

/**
 * A Bot API call that came back `ok: false` (or could not be made at all).
 * `code` is Telegram's `error_code` — 401 means the token is wrong or revoked,
 * 403 means the user blocked the bot, 429 carries `retryAfter`.
 */
export class TelegramApiError extends Error {
  constructor(
    public readonly method: string,
    public readonly code: number,
    message: string,
    public readonly retryAfter: number | null = null
  ) {
    super(message)
    this.name = "TelegramApiError"
  }
}

/**
 * Replace every occurrence of the bot token with `bot<redacted>`. Applied to
 * error text before it leaves the module: Telegram echoes the request URL in
 * some failures, and a leaked token is full control of the bot.
 */
export function redactToken(text: string, token: string): string {
  if (!token) return text
  let out = text.split(token).join("<redacted>")
  // Also catch a partial leak of just the secret half of "<bot_id>:<secret>".
  const secret = token.includes(":") ? token.slice(token.indexOf(":") + 1) : ""
  if (secret.length > 8) out = out.split(secret).join("<redacted>")
  return out
}

/** The numeric bot id embedded in a token (`<bot_id>:<secret>`), or null. */
export function botIdFromToken(token: string): string | null {
  const head = token.split(":")[0]?.trim() ?? ""
  return /^\d+$/.test(head) ? head : null
}

/**
 * Shape check for a @BotFather token. Cheap local rejection so an obviously
 * malformed value never reaches the network (and never lands in a URL).
 */
export function looksLikeBotToken(token: string): boolean {
  return /^\d{5,}:[A-Za-z0-9_-]{20,}$/.test(token.trim())
}

type Json = Record<string, unknown>

interface Envelope<T> {
  ok?: boolean
  result?: T
  error_code?: number
  description?: string
  parameters?: { retry_after?: number }
}

export class TelegramBot {
  constructor(private readonly token: string) {}

  /** The numeric bot id, or null when the token is malformed. */
  get botId(): string | null {
    return botIdFromToken(this.token)
  }

  private url(method: string): string {
    return `${TELEGRAM_API_BASE}/bot${this.token}/${method}`
  }

  private fail(method: string, message: string, code = 0, retryAfter: number | null = null): never {
    throw new TelegramApiError(method, code, redactToken(message, this.token), retryAfter)
  }

  private async unwrap<T>(method: string, res: Response): Promise<T> {
    const text = await res.text()
    let json: Envelope<T> = {}
    try {
      json = text ? (JSON.parse(text) as Envelope<T>) : {}
    } catch {
      /* keep {} — handled below */
    }
    if (json.ok === true) return json.result as T
    const code = json.error_code ?? res.status
    const retryAfter = json.parameters?.retry_after ?? null
    this.fail(method, json.description || text.slice(0, 300) || `HTTP ${res.status}`, code, retryAfter)
  }

  /** JSON POST of a Bot API method. */
  async call<T>(method: string, params: Json = {}): Promise<T> {
    let res: Response
    try {
      res = await fetch(this.url(method), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
    } catch (err) {
      this.fail(method, (err as Error).message)
    }
    return this.unwrap<T>(method, res)
  }

  /** multipart/form-data POST — used when Telegram must receive the bytes itself. */
  async upload<T>(
    method: string,
    fields: Record<string, string | undefined>,
    file: { field: string; filename: string; contentType: string; bytes: Buffer }
  ): Promise<T> {
    const form = new FormData()
    for (const [k, v] of Object.entries(fields)) {
      if (v != null && v !== "") form.append(k, v)
    }
    form.append(
      file.field,
      new Blob([new Uint8Array(file.bytes)], { type: file.contentType }),
      file.filename
    )

    let res: Response
    try {
      res = await fetch(this.url(method), {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
    } catch (err) {
      this.fail(method, (err as Error).message)
    }
    return this.unwrap<T>(method, res)
  }

  // ── Bot identity & webhook management ──────────────────────────────────────

  getMe(): Promise<TelegramUser> {
    return this.call<TelegramUser>("getMe")
  }

  /**
   * Point the bot at our callback. `secret_token` comes back on every delivery
   * as `X-Telegram-Bot-Api-Secret-Token`, which is how the route authenticates
   * the request; `drop_pending_updates` keeps a freshly connected bot from
   * replaying a backlog the workspace never saw.
   *
   * `allowed_updates` is deliberately narrow — we only act on messages and
   * callback queries, and anything else would just burn webhook deliveries.
   */
  setWebhook(url: string, secretToken: string, dropPending = true): Promise<boolean> {
    return this.call<boolean>("setWebhook", {
      url,
      secret_token: secretToken,
      drop_pending_updates: dropPending,
      allowed_updates: ["message", "edited_message", "callback_query"],
      max_connections: 40,
    })
  }

  deleteWebhook(dropPending = false): Promise<boolean> {
    return this.call<boolean>("deleteWebhook", { drop_pending_updates: dropPending })
  }

  getWebhookInfo(): Promise<TelegramWebhookInfo> {
    return this.call<TelegramWebhookInfo>("getWebhookInfo")
  }

  // ── Sending ───────────────────────────────────────────────────────────────

  sendMessage(chatId: string, text: string, extra: Json = {}): Promise<TelegramMessage> {
    return this.call<TelegramMessage>("sendMessage", {
      chat_id: chatId,
      text,
      // Telegram rejects an entirely empty `text`; callers guard, this is belt-and-braces.
      ...extra,
    })
  }

  sendLocation(
    chatId: string,
    latitude: number,
    longitude: number
  ): Promise<TelegramMessage> {
    return this.call<TelegramMessage>("sendLocation", {
      chat_id: chatId,
      latitude,
      longitude,
    })
  }

  /** The Bot API method and form field for each of our media message types. */
  static mediaMethod(type: string): { method: string; field: string } {
    switch (type) {
      case "image":
        return { method: "sendPhoto", field: "photo" }
      case "video":
        return { method: "sendVideo", field: "video" }
      case "audio":
        return { method: "sendAudio", field: "audio" }
      default:
        return { method: "sendDocument", field: "document" }
    }
  }

  /** Send media Telegram fetches itself from a public URL (or by `file_id`). */
  sendMediaByRef(
    chatId: string,
    type: string,
    ref: string,
    caption: string | null
  ): Promise<TelegramMessage> {
    const { method, field } = TelegramBot.mediaMethod(type)
    return this.call<TelegramMessage>(method, {
      chat_id: chatId,
      [field]: ref,
      ...(caption ? { caption } : {}),
    })
  }

  /** Send media by streaming the bytes to Telegram (URL not publicly reachable). */
  sendMediaBytes(
    chatId: string,
    type: string,
    file: { filename: string; contentType: string; bytes: Buffer },
    caption: string | null
  ): Promise<TelegramMessage> {
    const { method, field } = TelegramBot.mediaMethod(type)
    const limit = type === "image" ? MAX_PHOTO_BYTES : MAX_FILE_BYTES
    if (file.bytes.byteLength > limit) {
      this.fail(
        method,
        `File is too large for Telegram (${Math.round(file.bytes.byteLength / 1048576)} MB; limit ${limit / 1048576} MB).`,
        413
      )
    }
    return this.upload<TelegramMessage>(
      method,
      { chat_id: chatId, caption: caption ?? undefined },
      { field, ...file }
    )
  }

  // ── Receiving ─────────────────────────────────────────────────────────────

  getFile(fileId: string): Promise<TelegramFile> {
    return this.call<TelegramFile>("getFile", { file_id: fileId })
  }

  /**
   * Download a file the bot was sent. `getFile` yields a `file_path` valid for
   * roughly an hour, which is why inbound media is re-hosted at receive time
   * rather than linked.
   */
  async downloadFile(fileId: string): Promise<{ bytes: Buffer; contentType: string; path: string } | null> {
    const file = await this.getFile(fileId)
    if (!file.file_path) return null
    try {
      const res = await fetch(`${TELEGRAM_API_BASE}/file/bot${this.token}/${file.file_path}`, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      if (!res.ok) return null
      return {
        bytes: Buffer.from(await res.arrayBuffer()),
        contentType: res.headers.get("content-type") ?? "application/octet-stream",
        path: file.file_path,
      }
    } catch (err) {
      console.warn("[telegram] file download failed:", redactToken((err as Error).message, this.token))
      return null
    }
  }

  /** Newest profile photo of a user, as a `file_id`, or null when they have none. */
  async profilePhotoFileId(userId: number): Promise<string | null> {
    try {
      const photos = await this.call<{ total_count?: number; photos?: TelegramPhotoSize[][] }>(
        "getUserProfilePhotos",
        { user_id: userId, limit: 1 }
      )
      const sizes = photos.photos?.[0] ?? []
      // Largest rendition last — good enough for an avatar, still small.
      return sizes.length > 0 ? (sizes[sizes.length - 1]?.file_id ?? null) : null
    } catch {
      return null
    }
  }
}

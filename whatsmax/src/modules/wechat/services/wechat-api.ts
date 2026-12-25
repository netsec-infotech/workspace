import { tryRedis } from "@/lib/redis"

/**
 * WeChat Official Account API client — the one place that talks to
 * api.weixin.qq.com.
 *
 * Shaped like `CloudApi` (WhatsApp) and `TelegramBot`: a typed wrapper that
 * normalises the `{ errcode, errmsg }` envelope into a thrown `WechatApiError`,
 * so callers never branch on `json.errcode`.
 *
 * Three things are specific to WeChat and worth knowing before editing:
 *
 *  1. Every call needs an `access_token` fetched from the AppID + AppSecret, it
 *     expires after ~2 hours, and WeChat hands out a *shared* token per AppID —
 *     fetching a new one invalidates the old. So the token is cached in Redis
 *     (shared by the web process, the worker and the scheduler) and only
 *     re-fetched when it is about to expire or the API says it is stale.
 *  2. Replies go through the customer-service API, which may only answer a user
 *     who wrote in the last 48 hours. WeChat reports that as errcode 45015, and
 *     `describeError` turns it into something an agent can act on rather than a
 *     bare number.
 *  3. Outbound media must be uploaded first and sent by `media_id`; there is no
 *     send-by-URL form. Uploaded media is temporary (3 days), which is fine
 *     because we re-upload per send.
 */

export const WECHAT_API_BASE = "https://api.weixin.qq.com"

/** Request timeout. WeChat answers fast; a stuck call must not hold a worker. */
const TIMEOUT_MS = 20_000

/** Refresh this long before the reported expiry, so a token never expires in flight. */
const TOKEN_SKEW_MS = 5 * 60 * 1000

/** Errcodes that mean "the token is stale" — worth one forced refresh + retry. */
const STALE_TOKEN_CODES = new Set([40001, 40014, 42001, 42007])

export interface WechatEnvelope {
  errcode?: number
  errmsg?: string
  [k: string]: unknown
}

export class WechatApiError extends Error {
  readonly code: number
  readonly raw: WechatEnvelope

  constructor(code: number, message: string, raw: WechatEnvelope = {}) {
    super(message)
    this.name = "WechatApiError"
    this.code = code
    this.raw = raw
  }
}

/**
 * Turn an errcode into something a workspace admin can act on. Only the codes
 * that have a concrete fix are spelled out; the rest keep WeChat's own text.
 */
export function describeError(err: unknown): string {
  if (!(err instanceof WechatApiError)) {
    return `Could not reach WeChat: ${(err as Error).message}`
  }
  switch (err.code) {
    case 40001:
    case 40125:
      return "WeChat rejected the AppSecret. Copy it again from the Official Account console — it changes whenever it is reset there."
    case 40013:
      return "WeChat does not recognise that AppID. Check it against Settings → Account details in the Official Account console."
    case 40164:
      return "This server's IP address is not on the Official Account's IP whitelist. Add it under Settings → Security (IP whitelist) in the console."
    case 45015:
      return "WeChat only delivers a reply within 48 hours of the customer's last message, and that window has closed for this contact."
    case 48001:
      return "This Official Account is not authorised for customer-service messages. A verified Service Account (认证服务号) is required."
    case 50002:
      return "This Official Account is restricted by WeChat, so messages cannot be sent."
    case 45047:
      return "WeChat's daily customer-service reply quota for this contact has been reached."
    default:
      return `WeChat rejected the request (${err.code}): ${err.message}`
  }
}

async function fetchJson(
  url: string,
  init: RequestInit = {}
): Promise<{ status: number; json: WechatEnvelope; text: string }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, { ...init, signal: controller.signal })
    const text = await res.text()
    let json: WechatEnvelope = {}
    try {
      json = text ? (JSON.parse(text) as WechatEnvelope) : {}
    } catch {
      /* non-JSON body — keep {} and let the caller decide */
    }
    return { status: res.status, json, text }
  } finally {
    clearTimeout(timer)
  }
}

/** Throw on a non-zero errcode; `errcode: 0` and a bodiless 200 both pass. */
function unwrap(json: WechatEnvelope, text: string, status: number): WechatEnvelope {
  const code = typeof json.errcode === "number" ? json.errcode : 0
  if (code !== 0) {
    throw new WechatApiError(code, String(json.errmsg ?? "unknown error"), json)
  }
  if (status >= 400) {
    throw new WechatApiError(status, text.slice(0, 300) || `HTTP ${status}`)
  }
  return json
}

// ── Access token cache ───────────────────────────────────────────────────────

interface CachedToken {
  token: string
  expiresAt: number
}

/**
 * Process-local fallback, so a Redis outage costs one token fetch per process
 * rather than one per API call (WeChat rate-limits /cgi-bin/token hard).
 */
const localTokens = new Map<string, CachedToken>()

function tokenKey(appId: string): string {
  return `wechat:access_token:${appId}`
}

export interface WechatOaCredentials {
  appId: string
  appSecret: string
  /** 43-character EncodingAESKey; set only when the account runs in safe mode. */
  encodingAesKey?: string | null
}

export class WechatOa {
  readonly appId: string
  private readonly appSecret: string

  constructor(creds: WechatOaCredentials) {
    this.appId = (creds.appId ?? "").trim()
    this.appSecret = (creds.appSecret ?? "").trim()
  }

  /**
   * A valid access token, from cache when possible. `force` skips the cache —
   * used once after a stale-token errcode.
   */
  async accessToken(force = false): Promise<string> {
    if (!this.appId || !this.appSecret) {
      throw new WechatApiError(0, "WeChat AppID / AppSecret are not configured for this account.")
    }
    const key = tokenKey(this.appId)

    if (!force) {
      const local = localTokens.get(this.appId)
      if (local && local.expiresAt > Date.now()) return local.token

      const cached = await tryRedis<string | null>((redis) => redis.get(key), null)
      if (cached) {
        try {
          const parsed = JSON.parse(cached) as CachedToken
          if (parsed.token && parsed.expiresAt > Date.now()) {
            localTokens.set(this.appId, parsed)
            return parsed.token
          }
        } catch {
          /* corrupt cache entry — fall through to a fresh fetch */
        }
      }
    }

    const url =
      `${WECHAT_API_BASE}/cgi-bin/token?grant_type=client_credential` +
      `&appid=${encodeURIComponent(this.appId)}&secret=${encodeURIComponent(this.appSecret)}`
    const { status, json, text } = await fetchJson(url)
    unwrap(json, text, status)

    const token = String(json.access_token ?? "")
    if (!token) throw new WechatApiError(0, "WeChat returned no access token.")

    const expiresIn = Number(json.expires_in ?? 7200)
    const entry: CachedToken = {
      token,
      expiresAt: Date.now() + Math.max(expiresIn * 1000 - TOKEN_SKEW_MS, 60_000),
    }
    localTokens.set(this.appId, entry)
    const ttl = Math.max(Math.floor((entry.expiresAt - Date.now()) / 1000), 60)
    await tryRedis((redis) => redis.set(key, JSON.stringify(entry), "EX", ttl), null)
    return token
  }

  /** Drop the cached token everywhere, so the next call fetches a fresh one. */
  async forgetToken(): Promise<void> {
    localTokens.delete(this.appId)
    await tryRedis((redis) => redis.del(tokenKey(this.appId)), null)
  }

  private async call(
    method: "GET" | "POST",
    path: string,
    body?: unknown,
    query: Record<string, string> = {}
  ): Promise<WechatEnvelope> {
    const run = async (token: string) => {
      const params = new URLSearchParams({ access_token: token, ...query })
      const url = `${WECHAT_API_BASE}${path}?${params.toString()}`
      const init: RequestInit =
        method === "POST"
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              // WeChat expects UTF-8 JSON and rejects \uXXXX-escaped Chinese in
              // some endpoints, so the body is sent as raw UTF-8 bytes.
              body: Buffer.from(JSON.stringify(body ?? {}), "utf8"),
            }
          : { method: "GET" }
      const { status, json, text } = await fetchJson(url, init)
      return unwrap(json, text, status)
    }

    const token = await this.accessToken()
    try {
      return await run(token)
    } catch (err) {
      if (err instanceof WechatApiError && STALE_TOKEN_CODES.has(err.code)) {
        return run(await this.accessToken(true))
      }
      throw err
    }
  }

  // ── Diagnostics ───────────────────────────────────────────────────────────

  /**
   * The IP ranges WeChat calls out from. Cheapest call that proves the
   * credentials work AND that this server's IP is whitelisted.
   */
  async callbackIps(): Promise<string[]> {
    const json = await this.call("GET", "/cgi-bin/getcallbackip")
    return Array.isArray(json.ip_list) ? json.ip_list.map(String) : []
  }

  // ── Contacts ──────────────────────────────────────────────────────────────

  /**
   * A follower's profile. Only a verified Service Account gets this, and only
   * for users who are still subscribed, so callers treat a failure as "no
   * profile" rather than an error.
   */
  async userInfo(openId: string): Promise<{
    nickname?: string
    headimgurl?: string
    subscribe?: number
    language?: string
    remark?: string
  }> {
    const json = await this.call("GET", "/cgi-bin/user/info", undefined, {
      openid: openId,
      lang: "zh_CN",
    })
    return json as {
      nickname?: string
      headimgurl?: string
      subscribe?: number
      language?: string
    }
  }

  // ── Customer-service messages ─────────────────────────────────────────────

  /** Send a customer-service message. WeChat returns no message id. */
  private async customSend(payload: Record<string, unknown>): Promise<void> {
    await this.call("POST", "/cgi-bin/message/custom/send", payload)
  }

  async sendText(openId: string, content: string): Promise<void> {
    await this.customSend({ touser: openId, msgtype: "text", text: { content } })
  }

  async sendImage(openId: string, mediaId: string): Promise<void> {
    await this.customSend({ touser: openId, msgtype: "image", image: { media_id: mediaId } })
  }

  async sendVoice(openId: string, mediaId: string): Promise<void> {
    await this.customSend({ touser: openId, msgtype: "voice", voice: { media_id: mediaId } })
  }

  async sendVideo(
    openId: string,
    mediaId: string,
    opts: { thumbMediaId?: string; title?: string; description?: string } = {}
  ): Promise<void> {
    await this.customSend({
      touser: openId,
      msgtype: "video",
      video: {
        media_id: mediaId,
        ...(opts.thumbMediaId ? { thumb_media_id: opts.thumbMediaId } : {}),
        ...(opts.title ? { title: opts.title } : {}),
        ...(opts.description ? { description: opts.description } : {}),
      },
    })
  }

  /**
   * A single-article link card — the only way to hand a WeChat user a URL that
   * renders as something other than raw text (used for documents, which the
   * customer-service API has no message type for).
   */
  async sendLink(
    openId: string,
    article: { title: string; description?: string; url: string; picurl?: string }
  ): Promise<void> {
    await this.customSend({
      touser: openId,
      msgtype: "news",
      news: {
        articles: [
          {
            title: article.title.slice(0, 64),
            description: (article.description ?? "").slice(0, 120),
            url: article.url,
            ...(article.picurl ? { picurl: article.picurl } : {}),
          },
        ],
      },
    })
  }

  /** Show / hide the "typing" hint in the user's chat. Best-effort by design. */
  async typing(openId: string, on = true): Promise<void> {
    await this.customSend({ touser: openId, command: on ? "Typing" : "CancelTyping" })
  }

  // ── Media ─────────────────────────────────────────────────────────────────

  /**
   * Upload a temporary asset (valid 3 days) and return its `media_id`.
   * `type` is WeChat's own taxonomy: image | voice | video | thumb.
   */
  async uploadMedia(
    type: "image" | "voice" | "video" | "thumb",
    bytes: Buffer,
    filename: string,
    contentType: string
  ): Promise<string> {
    const token = await this.accessToken()
    const form = new FormData()
    form.append("media", new Blob([new Uint8Array(bytes)], { type: contentType }), filename)

    const url =
      `${WECHAT_API_BASE}/cgi-bin/media/upload` +
      `?access_token=${encodeURIComponent(token)}&type=${type}`
    const { status, json, text } = await fetchJson(url, { method: "POST", body: form })
    unwrap(json, text, status)

    const mediaId = String(json.media_id ?? json.thumb_media_id ?? "")
    if (!mediaId) throw new WechatApiError(0, "WeChat accepted the upload but returned no media id.")
    return mediaId
  }

  /**
   * Download an inbound asset by `media_id`. WeChat answers with either the
   * bytes or a JSON error body under the same 200, so the content type decides.
   */
  async downloadMedia(mediaId: string): Promise<{ bytes: Buffer; contentType: string }> {
    const token = await this.accessToken()
    const url =
      `${WECHAT_API_BASE}/cgi-bin/media/get` +
      `?access_token=${encodeURIComponent(token)}&media_id=${encodeURIComponent(mediaId)}`

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
    try {
      const res = await fetch(url, { signal: controller.signal })
      const contentType = res.headers.get("content-type") ?? "application/octet-stream"
      const bytes = Buffer.from(await res.arrayBuffer())

      if (contentType.includes("json") || contentType.includes("text/plain")) {
        let json: WechatEnvelope = {}
        try {
          json = JSON.parse(bytes.toString("utf8")) as WechatEnvelope
        } catch {
          /* fall through to the generic error below */
        }
        throw new WechatApiError(
          Number(json.errcode ?? 0),
          String(json.errmsg ?? "WeChat refused the media download."),
          json
        )
      }
      return { bytes, contentType }
    } finally {
      clearTimeout(timer)
    }
  }
}

/** WeChat's media taxonomy for a MIME type, plus a sane file extension. */
export function wechatMediaKind(contentType: string): {
  type: "image" | "voice" | "video" | "thumb"
  ext: string
} {
  const ct = (contentType ?? "").toLowerCase()
  if (ct.startsWith("image/")) {
    if (ct.includes("png")) return { type: "image", ext: ".png" }
    if (ct.includes("gif")) return { type: "image", ext: ".gif" }
    return { type: "image", ext: ".jpg" }
  }
  if (ct.startsWith("audio/")) {
    if (ct.includes("mp3") || ct.includes("mpeg")) return { type: "voice", ext: ".mp3" }
    return { type: "voice", ext: ".amr" }
  }
  if (ct.startsWith("video/")) return { type: "video", ext: ".mp4" }
  return { type: "image", ext: "" }
}

import { prisma } from "@/lib/db"
import { decryptJson } from "@/lib/crypto"
import { resolveMetaLoose } from "@/modules/integrations/credential-resolver"

/**
 * WhatsApp Cloud API client — port of app/Modules/Whatsapp/Services/CloudApiClient.php.
 *
 * Construction mirrors the Laravel static factories:
 *  - CloudApi.forWorkspace(workspaceId)          — active WABA + default phone number
 *  - CloudApi.forPhoneNumber(phoneNumberId, ws)  — a specific phone tied to the workspace's WABA
 *  - CloudApi.forChannelAccount(account)         — a ChannelAccount row (own encrypted creds first,
 *                                                  then WABA / system-token fallbacks)
 *  - CloudApi.fromCredentials(phoneId, token)    — bare constructor
 *
 * All requests are fetch-based. Send/media/upload calls throw MetaApiError
 * (carrying the parsed Meta `error` payload); template management and
 * account-status calls return non-throwing structured results, mirroring the
 * Laravel Response-returning surface.
 */

export const GRAPH_VERSION = "v20.0"
export const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`

type Json = Record<string, unknown>

export interface MetaErrorPayload {
  message?: string
  type?: string
  code?: number
  error_subcode?: number
  error_user_title?: string
  error_user_msg?: string
  fbtrace_id?: string
  [key: string]: unknown
}

/** Rich Graph API error: HTTP status + raw body + parsed Meta `error` object. */
export class MetaApiError extends Error {
  readonly operation: string
  readonly status: number
  readonly body: string
  readonly meta: MetaErrorPayload | null

  constructor(operation: string, status: number, body: string) {
    let meta: MetaErrorPayload | null = null
    try {
      meta = (JSON.parse(body) as { error?: MetaErrorPayload }).error ?? null
    } catch {
      /* non-JSON body */
    }
    super(`${operation} failed (${status}): ${meta?.message ?? body.slice(0, 500)}`)
    this.name = "MetaApiError"
    this.operation = operation
    this.status = status
    this.body = body
    this.meta = meta
  }
}

/** Non-throwing Graph response (mirror of Laravel's Http Response surface). */
export interface GraphResponse<T = Json> {
  ok: boolean
  status: number
  json: T
  body: string
}

export interface SendResult {
  /** Provider message id (`messages.0.id`, the wamid). */
  messageId: string
  raw: Json
}

export interface MediaUrlResult {
  url: string
  mime_type: string
}

export interface RegisterResult {
  success: boolean
  status: number
  response: Json
}

export type WhatsappMediaType = "image" | "video" | "document" | "audio" | "sticker"

// ---------------------------------------------------------------------------
// fetch plumbing
// ---------------------------------------------------------------------------

async function graphFetch(
  url: string,
  init: RequestInit,
  timeoutMs = 30_000
): Promise<GraphResponse> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, { ...init, signal: controller.signal })
    const body = await res.text()
    let json: Json = {}
    try {
      json = body ? (JSON.parse(body) as Json) : {}
    } catch {
      /* keep {} */
    }
    return { ok: res.ok, status: res.status, json, body }
  } finally {
    clearTimeout(timer)
  }
}

function authHeaders(token: string, extra?: Record<string, string>): Record<string, string> {
  return { Authorization: `Bearer ${token}`, ...(extra ?? {}) }
}

function expectOk(operation: string, resp: GraphResponse): GraphResponse {
  if (!resp.ok) throw new MetaApiError(operation, resp.status, resp.body)
  return resp
}

// ---------------------------------------------------------------------------
// Credential resolution (port of WhatsappBusinessAccount helpers)
// ---------------------------------------------------------------------------

/** Token stored on a WABA row (`system_user_token` preferred, then `access_token`). */
export function wabaAccessToken(waba: { credentials: string | null }): string | null {
  const creds = decryptJson<Record<string, string>>(waba.credentials) ?? {}
  return creds.system_user_token || creds.access_token || null
}

/**
 * Workspace token: active WABA credentials, falling back to the platform-level
 * Meta integration's system user token (Laravel CredentialResolver::system()).
 */
export async function resolveAccessTokenForWorkspace(workspaceId: number): Promise<string | null> {
  const waba = await prisma.whatsappBusinessAccount.findFirst({
    where: { workspace_id: workspaceId, status: "active" },
  })
  if (waba) {
    const token = wabaAccessToken(waba)
    if (token) return token
  }

  const meta = await resolveMetaLoose()
  return meta?.systemUserToken || null
}

/** Default sending phone: active whatsapp ChannelAccount first, then first WABA phone. */
export async function defaultPhoneNumberIdForWorkspace(workspaceId: number): Promise<string | null> {
  const fromChannel = await prisma.channelAccount.findFirst({
    where: {
      workspace_id: workspaceId,
      channel: "whatsapp",
      status: "active",
      phone_number_id: { not: null },
    },
    orderBy: { id: "asc" },
    select: { phone_number_id: true },
  })
  if (fromChannel?.phone_number_id) return fromChannel.phone_number_id

  const waba = await prisma.whatsappBusinessAccount.findFirst({
    where: { workspace_id: workspaceId, status: "active" },
    include: { phoneNumbers: { orderBy: { id: "asc" }, take: 1 } },
  })
  return waba?.phoneNumbers[0]?.phone_number_id ?? null
}

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

export class CloudApi {
  private constructor(
    private readonly _phoneNumberId: string,
    private readonly accessToken: string
  ) {}

  /** Bare constructor (mirrors `new CloudApiClient($phoneNumberId, $accessToken)`). */
  static fromCredentials(phoneNumberId: string, accessToken: string): CloudApi {
    return new CloudApi(phoneNumberId, accessToken)
  }

  /** Build from a workspace's active WABA + default phone number. */
  static async forWorkspace(workspaceId: number): Promise<CloudApi | null> {
    const waba = await prisma.whatsappBusinessAccount.findFirst({
      where: { workspace_id: workspaceId, status: "active" },
      include: { phoneNumbers: true },
    })
    if (!waba) {
      console.warn("[cloud-api] no active WABA for workspace", { workspaceId })
      return null
    }

    const token = wabaAccessToken(waba) ?? (await resolveAccessTokenForWorkspace(workspaceId))
    const phoneNumberId = (await defaultPhoneNumberIdForWorkspace(workspaceId)) ?? ""

    if (!token || phoneNumberId === "") {
      console.warn("[cloud-api] missing credentials", {
        workspaceId,
        wabaId: waba.waba_id,
        tokenEmpty: !token,
        phoneNumberId: phoneNumberId || "EMPTY",
        phoneCount: waba.phoneNumbers.length,
      })
      return null
    }

    return new CloudApi(phoneNumberId, token)
  }

  /** Build for a specific phone number that must belong to the workspace's active WABA. */
  static async forPhoneNumber(phoneNumberId: string, workspaceId: number): Promise<CloudApi | null> {
    const phone = await prisma.whatsappPhoneNumber.findFirst({
      where: {
        phone_number_id: phoneNumberId,
        waba: { workspace_id: workspaceId, status: "active" },
      },
      include: { waba: true },
    })
    if (!phone) {
      console.warn("[cloud-api] phone number not linked to workspace", {
        workspaceId,
        phoneNumberId,
      })
      return null
    }

    const token =
      wabaAccessToken(phone.waba) ?? (await resolveAccessTokenForWorkspace(workspaceId))
    if (!token) {
      console.warn("[cloud-api] no access token for phone", { workspaceId, phoneNumberId })
      return null
    }

    return new CloudApi(phoneNumberId, token)
  }

  /**
   * Build from a ChannelAccount row: use its own encrypted credentials +
   * phone_number_id when complete, otherwise fall back to the WABA-based
   * factories (mirrors the Laravel driver's forPhoneNumber → forWorkspace chain).
   */
  static async forChannelAccount(account: {
    workspace_id?: number | null
    phone_number_id?: string | null
    credentials?: string | null
  }): Promise<CloudApi | null> {
    const creds = decryptJson<Record<string, string>>(account.credentials ?? null) ?? {}
    const token = creds.access_token || creds.token || creds.system_user_token || ""
    const phoneId = account.phone_number_id ?? ""

    if (token && phoneId) return new CloudApi(phoneId, token)
    if (phoneId && account.workspace_id) {
      const client = await CloudApi.forPhoneNumber(phoneId, account.workspace_id)
      if (client) return client
    }
    if (account.workspace_id) return CloudApi.forWorkspace(account.workspace_id)
    return null
  }

  /** Phone number ID used for Graph API sends (matches webhook `metadata.phone_number_id`). */
  phoneNumberId(): string {
    return this._phoneNumberId
  }

  // -- Messaging ------------------------------------------------------------

  /** Send a text message. */
  async sendText(to: string, body: string, previewUrl = false): Promise<SendResult> {
    return this.sendMessage("sendText", {
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body, preview_url: previewUrl },
    })
  }

  /** Send a template message (components must be Meta send-shape). */
  async sendTemplate(
    to: string,
    templateName: string,
    language: string,
    components: Json[] = []
  ): Promise<SendResult> {
    return this.sendMessage("sendTemplate", {
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: templateName,
        language: { code: language },
        components,
      },
    })
  }

  /** Send a media message (image, video, document, audio) by media id or public link. */
  async sendMedia(
    to: string,
    type: WhatsappMediaType,
    mediaId: string,
    caption?: string | null,
    filename?: string | null,
    link?: string | null
  ): Promise<SendResult> {
    // Prefer an uploaded media id; fall back to a public URL so callers can
    // share remote media without an upload round-trip.
    const mediaPayload: Json = mediaId !== "" ? { id: mediaId } : { link: String(link ?? "") }
    if (caption) mediaPayload.caption = caption
    if (filename) mediaPayload.filename = filename

    return this.sendMessage("sendMedia", {
      messaging_product: "whatsapp",
      to,
      type,
      [type]: mediaPayload,
    })
  }

  /** Send a location (map pin) message. */
  async sendLocation(
    to: string,
    latitude: number,
    longitude: number,
    name?: string | null,
    address?: string | null
  ): Promise<SendResult> {
    const location: Json = { latitude, longitude }
    if (name) location.name = name
    if (address) location.address = address

    return this.sendMessage("sendLocation", {
      messaging_product: "whatsapp",
      to,
      type: "location",
      location,
    })
  }

  /** Send an interactive (button / list) message. */
  async sendInteractive(to: string, interactive: Json): Promise<SendResult> {
    return this.sendMessage("sendInteractive", {
      messaging_product: "whatsapp",
      to,
      type: "interactive",
      interactive,
    })
  }

  /** Mark an inbound message as read. Non-throwing (best-effort, like Laravel). */
  async markRead(messageId: string): Promise<GraphResponse> {
    return this.post(`/${this._phoneNumberId}/messages`, {
      messaging_product: "whatsapp",
      status: "read",
      message_id: messageId,
    })
  }

  /** Check whether phone numbers have WhatsApp. Returns `contacts` or [] (warn on failure). */
  async checkContacts(phones: string[]): Promise<Json[]> {
    const resp = await this.post(`/${this._phoneNumberId}/contacts`, {
      messaging_product: "whatsapp",
      contacts: phones,
    })
    const contacts = resp.json.contacts
    if (!resp.ok || !Array.isArray(contacts) || contacts.length === 0) {
      console.warn("[cloud-api] checkContacts failed", {
        status: resp.status,
        body: resp.body.slice(0, 500),
        phones,
      })
    }
    return Array.isArray(contacts) ? (contacts as Json[]) : []
  }

  // -- Media ----------------------------------------------------------------

  /** Upload a media file (Buffer) to the WhatsApp media endpoint. Returns the media ID. */
  async uploadMedia(
    data: Buffer | Uint8Array,
    mimeType: string,
    filename = "upload"
  ): Promise<string> {
    const form = new FormData()
    form.append("messaging_product", "whatsapp")
    form.append("file", new Blob([new Uint8Array(data)], { type: mimeType }), filename)

    const resp = await graphFetch(
      `${GRAPH_BASE}/${this._phoneNumberId}/media`,
      { method: "POST", headers: authHeaders(this.accessToken), body: form },
      60_000
    )
    expectOk("WhatsApp media upload", resp)
    return String(resp.json.id ?? "")
  }

  /** Resolve a WhatsApp media ID → download URL + mime type. */
  async getMediaUrl(mediaId: string): Promise<MediaUrlResult> {
    const qs = new URLSearchParams({ phone_number_id: this._phoneNumberId })
    const resp = await graphFetch(
      `${GRAPH_BASE}/${mediaId}?${qs}`,
      { headers: authHeaders(this.accessToken) },
      15_000
    )
    expectOk("WhatsApp media lookup", resp)
    return {
      url: String(resp.json.url ?? ""),
      mime_type: String(resp.json.mime_type ?? ""),
    }
  }

  /** Download raw bytes from a WhatsApp media URL (token-authenticated). */
  async downloadMedia(url: string): Promise<Buffer> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 60_000)
    try {
      const res = await fetch(url, {
        headers: authHeaders(this.accessToken),
        signal: controller.signal,
      })
      if (!res.ok) {
        throw new MetaApiError("WhatsApp media download", res.status, await res.text())
      }
      return Buffer.from(await res.arrayBuffer())
    } finally {
      clearTimeout(timer)
    }
  }

  // -- Templates ------------------------------------------------------------

  /** Fetch templates from Meta (returns `data` or [], mirroring the Laravel client). */
  async fetchTemplates(wabaId: string): Promise<Json[]> {
    const resp = await graphFetch(
      `${GRAPH_BASE}/${wabaId}/message_templates?limit=200`,
      { headers: authHeaders(this.accessToken) },
      30_000
    )
    if (!resp.ok) {
      console.warn("[cloud-api] fetchTemplates failed", {
        status: resp.status,
        body: resp.body.slice(0, 500),
      })
    }
    return Array.isArray(resp.json.data) ? (resp.json.data as Json[]) : []
  }

  /** Submit a new template to Meta. */
  async submitTemplate(wabaId: string, template: Json): Promise<GraphResponse> {
    return graphFetch(
      `${GRAPH_BASE}/${wabaId}/message_templates`,
      {
        method: "POST",
        headers: authHeaders(this.accessToken, { "Content-Type": "application/json" }),
        body: JSON.stringify(template),
      },
      30_000
    )
  }

  /**
   * Edit an existing template on Meta. Name and language cannot be changed —
   * only category and components are editable. Editing resets the template to PENDING.
   */
  async editTemplate(
    metaTemplateId: string,
    template: { category?: string | null; components?: unknown }
  ): Promise<GraphResponse> {
    const payload: Json = {}
    if (template.category) payload.category = template.category
    if (Array.isArray(template.components) && template.components.length > 0) {
      payload.components = template.components
    }

    return graphFetch(
      `${GRAPH_BASE}/${metaTemplateId}`,
      {
        method: "POST",
        headers: authHeaders(this.accessToken, { "Content-Type": "application/json" }),
        body: JSON.stringify(payload),
      },
      30_000
    )
  }

  /** Delete a template from Meta by name (removes every language for that name). */
  async deleteTemplate(wabaId: string, name: string): Promise<GraphResponse> {
    const qs = new URLSearchParams({ name })
    return graphFetch(
      `${GRAPH_BASE}/${wabaId}/message_templates?${qs}`,
      { method: "DELETE", headers: authHeaders(this.accessToken) },
      30_000
    )
  }

  // -- Account / phone numbers ------------------------------------------------

  /** Request a display name change for a phone number. */
  async requestDisplayNameChange(phoneNumberId: string, newName: string): Promise<RegisterResult> {
    return CloudApi.requestDisplayNameChangeDirect(phoneNumberId, newName, this.accessToken)
  }

  /** Verify that the access token and WABA are valid. */
  async verifyCredentials(wabaId: string): Promise<boolean> {
    const qs = new URLSearchParams({ fields: "id,name" })
    const resp = await graphFetch(
      `${GRAPH_BASE}/${wabaId}?${qs}`,
      { headers: authHeaders(this.accessToken) },
      10_000
    )
    return resp.ok && Boolean(resp.json.id)
  }

  // -- Static Graph helpers (no phone_number_id required) --------------------

  /** List phone numbers attached to a WhatsApp Business Account. */
  static async fetchWabaPhoneNumbers(wabaId: string, accessToken: string): Promise<Json[]> {
    const qs = new URLSearchParams({
      fields: "id,display_phone_number,verified_name,quality_rating,throughput",
    })
    const resp = await graphFetch(
      `${GRAPH_BASE}/${wabaId}/phone_numbers?${qs}`,
      { headers: authHeaders(accessToken) },
      30_000
    )
    expectOk("Meta phone_numbers request", resp)
    return Array.isArray(resp.json.data) ? (resp.json.data as Json[]) : []
  }

  /** Load a single phone number node by ID (for display name / inbox labels). */
  static async fetchPhoneNumberDetails(
    phoneNumberId: string,
    accessToken: string
  ): Promise<Json | null> {
    const qs = new URLSearchParams({
      fields:
        "id,display_phone_number,verified_name,quality_rating,throughput,code_verification_status,name_status,requested_verified_name,account_mode",
    })
    const resp = await graphFetch(
      `${GRAPH_BASE}/${phoneNumberId}?${qs}`,
      { headers: authHeaders(accessToken) },
      15_000
    )
    if (!resp.ok) return null
    return resp.json && typeof resp.json === "object" ? resp.json : null
  }

  /**
   * Register a phone number with the WhatsApp Cloud API.
   *
   * A number added through Embedded Signup is created in a PENDING state and
   * cannot send/receive until it is registered. Registration moves it to
   * CONNECTED (active). For a brand-new number any 6-digit PIN works; if the
   * number already has two-step verification enabled the matching PIN is required.
   */
  static async registerPhoneNumber(
    phoneNumberId: string,
    accessToken: string,
    pin = "123456"
  ): Promise<RegisterResult> {
    const resp = await graphFetch(
      `${GRAPH_BASE}/${phoneNumberId}/register`,
      {
        method: "POST",
        headers: authHeaders(accessToken, { "Content-Type": "application/json" }),
        body: JSON.stringify({ messaging_product: "whatsapp", pin }),
      },
      30_000
    )
    return { success: resp.ok, status: resp.status, response: resp.json }
  }

  /** Static display-name change — uses a bare token directly (bypasses factory). */
  static async requestDisplayNameChangeDirect(
    phoneNumberId: string,
    newName: string,
    token: string
  ): Promise<RegisterResult> {
    const resp = await graphFetch(
      `${GRAPH_BASE}/${phoneNumberId}`,
      {
        method: "POST",
        headers: authHeaders(token, { "Content-Type": "application/json" }),
        body: JSON.stringify({ verified_name: newName }),
      },
      15_000
    )
    return { success: resp.ok, status: resp.status, response: resp.json }
  }

  /**
   * Upload a file via the Meta Resumable Upload API and return the
   * header_handle string (e.g. "4::aW1hZ2U...") used as
   * `example.header_handle` in template submissions.
   */
  static async resumableUpload(
    appId: string,
    accessToken: string,
    data: Buffer | Uint8Array,
    mimeType: string
  ): Promise<string> {
    const sessionResp = await graphFetch(
      `${GRAPH_BASE}/${appId}/uploads`,
      {
        method: "POST",
        headers: authHeaders(accessToken, { "Content-Type": "application/json" }),
        body: JSON.stringify({ file_length: data.byteLength, file_type: mimeType }),
      },
      30_000
    )
    expectOk("Meta upload session", sessionResp)

    const sessionId = String(sessionResp.json.id ?? "")
    if (!sessionId) {
      throw new MetaApiError("Meta upload session", sessionResp.status, sessionResp.body)
    }

    const uploadResp = await graphFetch(
      `${GRAPH_BASE}/${sessionId}`,
      {
        method: "POST",
        headers: {
          Authorization: `OAuth ${accessToken}`,
          file_offset: "0",
          "Content-Type": mimeType,
        },
        body: new Uint8Array(data),
      },
      120_000
    )
    expectOk("Meta resumable upload", uploadResp)

    const handle = String(uploadResp.json.h ?? "")
    if (!handle) {
      throw new MetaApiError("Meta resumable upload", uploadResp.status, uploadResp.body)
    }
    return handle
  }

  // -- internals --------------------------------------------------------------

  private async sendMessage(operation: string, payload: Json): Promise<SendResult> {
    const resp = await this.post(`/${this._phoneNumberId}/messages`, payload)
    expectOk(operation, resp)
    const messages = resp.json.messages
    const messageId =
      Array.isArray(messages) && messages[0] && typeof messages[0] === "object"
        ? String((messages[0] as Json).id ?? "")
        : ""
    return { messageId, raw: resp.json }
  }

  private post(path: string, data: Json): Promise<GraphResponse> {
    return graphFetch(
      `${GRAPH_BASE}${path}`,
      {
        method: "POST",
        headers: authHeaders(this.accessToken, { "Content-Type": "application/json" }),
        body: JSON.stringify(data),
      },
      30_000
    )
  }
}

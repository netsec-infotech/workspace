import { TOKEN_ABILITIES, TOKEN_ABILITY_LABELS, WEBHOOK_EVENTS } from "./constants"

/**
 * The ONE catalogue of the public REST API (`/api/v1`). The in-app reference
 * page (`/app/api-docs`) and the OpenAPI document (`/api/v1/openapi.json`) are
 * both rendered from it, so they cannot drift apart.
 *
 * Content mirrors Laravel `resources/js/Pages/client/Api/Docs.jsx`; every entry
 * is verified against `routes/api.php`, `App\Http\Controllers\Api\V1\*` and the
 * port's `src/app/api/v1/**` handlers (tests/unit/developer-api-catalogue.test.ts
 * fails when a path or method here has no matching `route.ts` export).
 *
 * Placeholders: `{BASE_URL}` is the API base (`https://host/api/v1`) and
 * `{TOKEN}` a personal access token. Use `fillPlaceholders()` before display.
 */

export type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE"

export interface ApiParam {
  name: string
  in: "path" | "query" | "body"
  /** `string`, `integer`, `boolean`, `object`, or `array<…>` of those. */
  type: string
  /** OpenAPI string format, e.g. `date-time`, `email`, `uri`. */
  format?: string
  required?: boolean
  description: string
  enum?: readonly string[]
}

export interface ApiEndpoint {
  id: string
  method: HttpMethod
  path: string
  summary: string
  description?: string
  /** Token ability the endpoint requires; `null` = any valid token. */
  scope: string | null
  params: ApiParam[]
  requestExample?: unknown
  responseStatus: number
  responseExample: unknown
  paginated?: "page" | "cursor" | false
}

export interface ApiSection {
  id: string
  title: string
  description: string
  endpoints: ApiEndpoint[]
}

export const API_BASE_PATH = "/api/v1"

/** Rate limits — routes/api.php `throttle:api` (60/min) and `throttle:10,1` on login. */
export const API_RATE_LIMITS = { perMinute: 60, loginPerMinute: 10 } as const

// ── Shared params ─────────────────────────────────────────────────────────────

const idParam = (name: string, description: string): ApiParam => ({
  name,
  in: "path",
  type: "integer",
  required: true,
  description,
})

const PAGE_PARAM: ApiParam = {
  name: "page",
  in: "query",
  type: "integer",
  description: "Page number, starting at 1.",
}

const CURSOR_PARAM: ApiParam = {
  name: "cursor",
  in: "query",
  type: "string",
  description: "Opaque cursor taken from meta.next_cursor or meta.prev_cursor of a previous response.",
}

const CHANNELS = ["whatsapp", "sms", "email"] as const
const CONVERSATION_STATUSES = ["open", "pending", "resolved", "snoozed"] as const
const CAMPAIGN_STATUSES = [
  "draft",
  "queued",
  "sending",
  "paused",
  "completed",
  "failed",
] as const
const AUDIENCE_TYPES = ["segment", "contact_list", "tag", "csv"] as const

function body(
  name: string,
  type: string,
  description: string,
  extra: Partial<Pick<ApiParam, "required" | "enum" | "format">> = {}
): ApiParam {
  return { name, in: "body", type, description, ...extra }
}

/** Contact fields accepted by POST and PATCH /contacts (ContactApiController rules). */
const CONTACT_BODY: ApiParam[] = [
  body("phone_e164", "string", "Phone number in E.164 format, e.g. +8801700000001."),
  body("email", "string", "Email address (max 255 characters).", { format: "email" }),
  body("first_name", "string", "Given name (max 100 characters)."),
  body("last_name", "string", "Family name (max 100 characters)."),
  body("country", "string", "Two-letter ISO country code."),
  body("language", "string", "Language code (max 10 characters)."),
  body("opt_in_whatsapp", "boolean", "Whether the contact agreed to receive WhatsApp messages."),
  body("opt_in_sms", "boolean", "Whether the contact agreed to receive SMS."),
  body("opt_in_email", "boolean", "Whether the contact agreed to receive email."),
  body("custom_fields", "object", "Key/value map of custom fields (up to 50, string values up to 1000 characters)."),
  body("source", "string", "Where the contact came from (max 100 characters)."),
]

const CAMPAIGN_BODY_OPTIONAL: ApiParam[] = [
  body("audience_type", "string", "How the audience is selected. Defaults to segment.", {
    enum: AUDIENCE_TYPES,
  }),
  body("audience_ref", "string", "Reference for the audience, e.g. the segment id or tag name."),
  body("template_ref", "object", "Template reference for the channel, e.g. a WhatsApp template name and language."),
  body("payload_json", "object", "Channel-specific message payload (body, subject, variables)."),
  body("schedule_at", "string", "When to send. Leave empty to send on launch.", { format: "date-time" }),
  body("timezone", "string", "IANA timezone for the schedule (max 64 characters)."),
]

// ── Example payloads ──────────────────────────────────────────────────────────

const TS = "2026-01-15T10:30:00+00:00"
const TS_LATER = "2026-01-15T10:32:10+00:00"

const CONTACT = {
  id: 42,
  uuid: "9d2f6c1e-7f7a-4c53-9b1e-0a5e2f4f8c11",
  phone_e164: "+8801700000001",
  email: "rahim@example.com",
  first_name: "Rahim",
  last_name: "Uddin",
  full_name: "Rahim Uddin",
  country: "BD",
  language: "en",
  opt_in_whatsapp: true,
  opt_in_sms: false,
  opt_in_email: true,
  custom_fields: { plan: "gold" },
  tags: ["vip"],
  avatar_url: null,
  workspace_id: 1,
  source: "api",
  last_seen_at: null,
  created_at: TS,
  updated_at: TS,
}

const SEGMENT = {
  id: 7,
  name: "VIP",
  type: "static",
  rules: [],
  contact_count: 128,
  workspace_id: 1,
  created_at: TS,
  updated_at: TS,
}

const CAMPAIGN = {
  id: 12,
  name: "Flash Sale",
  channel: "whatsapp",
  status: "draft",
  audience_type: "segment",
  audience_ref: "7",
  template_ref: { name: "flash_sale", language: "en" },
  schedule_at: null,
  timezone: "Asia/Dhaka",
  workspace_id: 1,
  stats: { total: 0, queued: 0, sent: 0, delivered: 0, read: 0, failed: 0 },
  created_at: TS,
  updated_at: TS,
}

const RECIPIENT = {
  id: 501,
  campaign_id: 12,
  contact_id: 42,
  status: "delivered",
  provider_message_id: "wamid.HBgNODgwMTcwMDAwMDAwMRUCABEYEjdGNkE5",
  error_message: null,
  sent_at: TS,
}

const CONVERSATION = {
  id: 88,
  channel: "whatsapp",
  channel_account_id: 3,
  contact_id: 42,
  status: "open",
  assigned_user_id: 5,
  unread_count: 2,
  last_message_at: TS_LATER,
  workspace_id: 1,
  created_at: TS,
}

const MESSAGE = {
  id: 9001,
  conversation_id: 88,
  direction: "inbound",
  channel: "whatsapp",
  type: "text",
  body: "Hi, where is my order?",
  status: "delivered",
  provider_message_id: "wamid.HBgNODgwMTcwMDAwMDAwMRUCABIYFDNB",
  sent_by: "human",
  sent_at: TS,
  created_at: TS,
}

const KNOWLEDGE_BASE = {
  id: 4,
  name: "Help Center",
  embedding_model: "text-embedding-3-small",
  status: "active",
  workspace_id: 1,
  documents_count: 1,
  created_at: TS,
}

const KB_DOCUMENT = {
  id: 31,
  kb_id: 4,
  source_type: "url",
  source_ref: "https://example.com/faq",
  title: "FAQ",
  status: "pending",
  created_at: TS,
}

const WEBHOOK = {
  id: 1,
  url: "https://yourapp.com/webhook",
  events: ["contact.created", "campaign.completed"],
  enabled: true,
  description: "CRM sync",
  created_at: TS,
}

/** Laravel `paginate()` resource-collection envelope. */
function pageList(path: string, item: unknown, perPage: number) {
  const url = `{BASE_URL}${path}`
  return {
    data: [item],
    links: { first: `${url}?page=1`, last: `${url}?page=1`, prev: null, next: null },
    meta: {
      current_page: 1,
      from: 1,
      last_page: 1,
      links: [
        { url: null, label: "&laquo; Previous", active: false },
        { url: `${url}?page=1`, label: "1", active: true },
        { url: null, label: "Next &raquo;", active: false },
      ],
      path: url,
      per_page: perPage,
      to: 1,
      total: 1,
    },
  }
}

/** Laravel `cursorPaginate()` resource-collection envelope. */
function cursorList(path: string, item: unknown, perPage: number) {
  const url = `{BASE_URL}${path}`
  const next = "eyJpZCI6NDIsIl9wb2ludHNUb05leHRJdGVtcyI6dHJ1ZX0"
  return {
    data: [item],
    links: { first: null, last: null, prev: null, next: `${url}?cursor=${next}` },
    meta: { path: url, per_page: perPage, next_cursor: next, prev_cursor: null },
  }
}

// ── Catalogue ─────────────────────────────────────────────────────────────────

export const API_CATALOGUE: ApiSection[] = [
  {
    id: "authentication",
    title: "Authentication",
    description:
      "Every request carries a personal access token as a bearer token. These endpoints work with any valid token, whatever its scopes.",
    endpoints: [
      {
        id: "me.show",
        method: "GET",
        path: "/api/v1/me",
        summary: "Return the user the token belongs to.",
        description: "The quickest way to check that a token works.",
        scope: null,
        params: [],
        responseStatus: 200,
        responseExample: {
          id: 5,
          name: "Rahim Uddin",
          email: "rahim@example.com",
          role: "client",
          status: "active",
          email_verified_at: TS,
          created_at: TS,
        },
      },
      {
        id: "tokens.create",
        method: "POST",
        path: "/api/v1/tokens",
        summary: "Create a personal access token.",
        description:
          "The plain-text token is returned once, in this response only. Leave abilities empty to grant every scope (*).",
        scope: null,
        params: [
          body("name", "string", "A label for the token (max 100 characters).", { required: true }),
          body("abilities", "array<string>", "Scopes to grant. Use * for full access. Defaults to [\"*\"].", {
            enum: ["*", ...TOKEN_ABILITIES],
          }),
          body("expires_at", "string", "Expiry date. Must be in the future. Leave empty for a token that never expires.", {
            format: "date-time",
          }),
        ],
        requestExample: { name: "My Token", abilities: ["contacts:read"], expires_at: "2027-01-01" },
        responseStatus: 201,
        responseExample: {
          id: 1,
          name: "My Token",
          token: "1|aBcD3fGhIjKlMnOpQrStUvWxYz0123456789abcd",
          abilities: ["contacts:read"],
          expires_at: "2027-01-01T00:00:00+00:00",
          created_at: TS,
        },
      },
      {
        id: "tokens.list",
        method: "GET",
        path: "/api/v1/tokens",
        summary: "List your personal access tokens.",
        description: "Token values are never returned again, only their metadata.",
        scope: null,
        params: [],
        responseStatus: 200,
        responseExample: {
          data: [
            {
              id: 1,
              name: "My Token",
              abilities: ["contacts:read"],
              last_used_at: TS_LATER,
              expires_at: "2027-01-01T00:00:00+00:00",
              created_at: TS,
            },
          ],
        },
        paginated: false,
      },
      {
        id: "tokens.revoke",
        method: "DELETE",
        path: "/api/v1/tokens/{tokenId}",
        summary: "Revoke a personal access token.",
        scope: null,
        params: [idParam("tokenId", "The token id.")],
        responseStatus: 200,
        responseExample: { ok: true },
      },
    ],
  },
  {
    id: "contacts",
    title: "Contacts",
    description: "Create, read, update and delete the contacts in the token's workspace.",
    endpoints: [
      {
        id: "contacts.list",
        method: "GET",
        path: "/api/v1/contacts",
        summary: "List contacts, newest first.",
        description: "Cursor paginated, 25 per request. Follow meta.next_cursor to read the next batch.",
        scope: "contacts:read",
        params: [
          { name: "search", in: "query", type: "string", description: "Match against first name, last name, email or phone." },
          { name: "segment_id", in: "query", type: "integer", description: "Only contacts in this segment." },
          { name: "tag", in: "query", type: "string", description: "Only contacts carrying this tag name." },
          { name: "opt_in_whatsapp", in: "query", type: "boolean", description: "Filter by WhatsApp opt-in (true or false)." },
          CURSOR_PARAM,
        ],
        responseStatus: 200,
        responseExample: cursorList("/contacts", CONTACT, 25),
        paginated: "cursor",
      },
      {
        id: "contacts.create",
        method: "POST",
        path: "/api/v1/contacts",
        summary: "Create a contact.",
        description: "All fields are optional, but a contact needs a phone number or an email to be reachable.",
        scope: "contacts:write",
        params: CONTACT_BODY,
        requestExample: { phone_e164: "+8801700000001", first_name: "Rahim", opt_in_whatsapp: true },
        responseStatus: 201,
        responseExample: { data: CONTACT },
      },
      {
        id: "contacts.get",
        method: "GET",
        path: "/api/v1/contacts/{id}",
        summary: "Retrieve a contact.",
        scope: "contacts:read",
        params: [idParam("id", "The contact id.")],
        responseStatus: 200,
        responseExample: { data: CONTACT },
      },
      {
        id: "contacts.update",
        method: "PATCH",
        path: "/api/v1/contacts/{id}",
        summary: "Update a contact.",
        description: "Send only the fields you want to change.",
        scope: "contacts:write",
        params: [idParam("id", "The contact id."), ...CONTACT_BODY],
        requestExample: { first_name: "Rahim", custom_fields: { plan: "gold" } },
        responseStatus: 200,
        responseExample: { data: CONTACT },
      },
      {
        id: "contacts.delete",
        method: "DELETE",
        path: "/api/v1/contacts/{id}",
        summary: "Delete a contact.",
        scope: "contacts:write",
        params: [idParam("id", "The contact id.")],
        responseStatus: 200,
        responseExample: { ok: true },
      },
    ],
  },
  {
    id: "segments",
    title: "Segments",
    description: "Group contacts into static lists or rule-based dynamic segments.",
    endpoints: [
      {
        id: "segments.list",
        method: "GET",
        path: "/api/v1/segments",
        summary: "List segments, newest first.",
        description: "Page paginated, 25 per page.",
        scope: "contacts:read",
        params: [PAGE_PARAM],
        responseStatus: 200,
        responseExample: pageList("/segments", SEGMENT, 25),
        paginated: "page",
      },
      {
        id: "segments.create",
        method: "POST",
        path: "/api/v1/segments",
        summary: "Create a segment.",
        scope: "contacts:write",
        params: [
          body("name", "string", "Segment name (max 200 characters).", { required: true }),
          body("type", "string", "Defaults to static.", { enum: ["static", "dynamic"] }),
          body("rules", "array<object>", "Filter rules for a dynamic segment."),
        ],
        requestExample: { name: "VIP", type: "static" },
        responseStatus: 201,
        responseExample: { data: { ...SEGMENT, contact_count: 0 } },
      },
      {
        id: "segments.contacts",
        method: "GET",
        path: "/api/v1/segments/{id}/contacts",
        summary: "List the contacts in a segment.",
        description: "Page paginated, 25 per page.",
        scope: "contacts:read",
        params: [idParam("id", "The segment id."), PAGE_PARAM],
        responseStatus: 200,
        responseExample: pageList("/segments/7/contacts", CONTACT, 25),
        paginated: "page",
      },
    ],
  },
  {
    id: "campaigns",
    title: "Campaigns",
    description: "Create broadcast campaigns, launch or pause them and read delivery results.",
    endpoints: [
      {
        id: "campaigns.list",
        method: "GET",
        path: "/api/v1/campaigns",
        summary: "List campaigns, newest first.",
        description: "Page paginated, 25 per page.",
        scope: "campaigns:read",
        params: [
          { name: "channel", in: "query", type: "string", description: "Filter by channel.", enum: CHANNELS },
          { name: "status", in: "query", type: "string", description: "Filter by status.", enum: CAMPAIGN_STATUSES },
          PAGE_PARAM,
        ],
        responseStatus: 200,
        responseExample: pageList("/campaigns", CAMPAIGN, 25),
        paginated: "page",
      },
      {
        id: "campaigns.create",
        method: "POST",
        path: "/api/v1/campaigns",
        summary: "Create a draft campaign.",
        description: "The campaign is saved as a draft. Call the launch endpoint to send it.",
        scope: "campaigns:write",
        params: [
          body("name", "string", "Campaign name (max 200 characters).", { required: true }),
          body("channel", "string", "Channel to send on.", { required: true, enum: CHANNELS }),
          ...CAMPAIGN_BODY_OPTIONAL,
        ],
        requestExample: {
          name: "Flash Sale",
          channel: "whatsapp",
          audience_type: "segment",
          audience_ref: "7",
          template_ref: { name: "flash_sale", language: "en" },
        },
        responseStatus: 201,
        responseExample: { data: CAMPAIGN },
      },
      {
        id: "campaigns.get",
        method: "GET",
        path: "/api/v1/campaigns/{id}",
        summary: "Retrieve a campaign with fresh delivery stats.",
        description: "Stats are recomputed from the recipient rows on every call.",
        scope: "campaigns:read",
        params: [idParam("id", "The campaign id.")],
        responseStatus: 200,
        responseExample: {
          data: {
            ...CAMPAIGN,
            status: "completed",
            stats: { total: 128, queued: 0, sent: 6, delivered: 90, read: 30, failed: 2 },
          },
        },
      },
      {
        id: "campaigns.launch",
        method: "POST",
        path: "/api/v1/campaigns/{id}/launch",
        summary: "Launch a draft or paused campaign.",
        description:
          "Sending starts immediately unless schedule_at is in the future. Counts against the plan's monthly campaign limit.",
        scope: "campaigns:write",
        params: [
          idParam("id", "The campaign id."),
          body("schedule_at", "string", "Override the send time. Send an empty value to clear the schedule and send now.", {
            format: "date-time",
          }),
        ],
        requestExample: { schedule_at: "2026-05-01T10:00:00Z" },
        responseStatus: 200,
        responseExample: { ok: true, status: "queued", schedule_at: "2026-05-01T10:00:00+00:00" },
      },
      {
        id: "campaigns.pause",
        method: "POST",
        path: "/api/v1/campaigns/{id}/pause",
        summary: "Pause a campaign that is sending.",
        description: "Only campaigns with status sending can be paused. Launch it again to resume.",
        scope: "campaigns:write",
        params: [idParam("id", "The campaign id.")],
        responseStatus: 200,
        responseExample: { ok: true, status: "paused" },
      },
      {
        id: "campaigns.recipients",
        method: "GET",
        path: "/api/v1/campaigns/{id}/recipients",
        summary: "List a campaign's recipients and their delivery status.",
        description: "Page paginated, 50 per page.",
        scope: "campaigns:read",
        params: [idParam("id", "The campaign id."), PAGE_PARAM],
        responseStatus: 200,
        responseExample: pageList("/campaigns/12/recipients", RECIPIENT, 50),
        paginated: "page",
      },
    ],
  },
  {
    id: "messages",
    title: "Messages",
    description: "Send a one-off transactional message to a contact you already have.",
    endpoints: [
      {
        id: "messages.send",
        method: "POST",
        path: "/api/v1/messages/send",
        summary: "Send a message to a contact.",
        description:
          "WhatsApp sends a template when template_name is given, otherwise a plain text body. SMS sends body through the workspace's default provider. The email channel is accepted but not available yet and returns 422.",
        scope: "messages:write",
        params: [
          body("contact_id", "integer", "The contact to message. It needs an E.164 phone number.", { required: true }),
          body("channel", "string", "Channel to send on.", { required: true, enum: CHANNELS }),
          body("type", "string", "Optional message type hint, e.g. text or template."),
          body("body", "string", "Message text for plain text sends."),
          body("template_name", "string", "Approved WhatsApp template name."),
          body("template_vars", "object", "Template body variables, keyed by position, e.g. {\"1\": \"ORD-99\"}."),
        ],
        requestExample: {
          contact_id: 42,
          channel: "whatsapp",
          template_name: "order_confirmation",
          template_vars: { "1": "ORD-99" },
        },
        responseStatus: 200,
        responseExample: { provider_message_id: "wamid.HBgNODgwMTcwMDAwMDAwMRUCABEYEjdGNkE5", status: "sent" },
      },
    ],
  },
  {
    id: "conversations",
    title: "Conversations",
    description: "Read inbox conversations and the messages inside them.",
    endpoints: [
      {
        id: "conversations.list",
        method: "GET",
        path: "/api/v1/conversations",
        summary: "List conversations, most recent activity first.",
        description: "Cursor paginated, 25 per request. Follow meta.next_cursor to read the next batch.",
        scope: "conversations:read",
        params: [
          { name: "channel", in: "query", type: "string", description: "Filter by the channel of the connected account, e.g. whatsapp." },
          { name: "status", in: "query", type: "string", description: "Filter by status.", enum: CONVERSATION_STATUSES },
          { name: "assigned_to", in: "query", type: "integer", description: "Only conversations assigned to this user id." },
          CURSOR_PARAM,
        ],
        responseStatus: 200,
        responseExample: cursorList("/conversations", CONVERSATION, 25),
        paginated: "cursor",
      },
      {
        id: "conversations.messages",
        method: "GET",
        path: "/api/v1/conversations/{id}/messages",
        summary: "List the messages in a conversation, oldest first.",
        description: "Page paginated, 50 per page.",
        scope: "conversations:read",
        params: [idParam("id", "The conversation id."), PAGE_PARAM],
        responseStatus: 200,
        responseExample: pageList("/conversations/88/messages", MESSAGE, 50),
        paginated: "page",
      },
    ],
  },
  {
    id: "webhooks",
    title: "Webhooks",
    description: "Register HTTPS endpoints that receive signed event notifications.",
    endpoints: [
      {
        id: "webhooks.list",
        method: "GET",
        path: "/api/v1/webhooks",
        summary: "List your webhook endpoints.",
        description: "Signing secrets are not included.",
        scope: "webhooks:write",
        params: [],
        responseStatus: 200,
        responseExample: { data: [WEBHOOK] },
        paginated: false,
      },
      {
        id: "webhooks.create",
        method: "POST",
        path: "/api/v1/webhooks",
        summary: "Register a webhook endpoint.",
        description:
          "The signing secret (whsec_…) is returned once, in this response only. Leave events empty to receive every event.",
        scope: "webhooks:write",
        params: [
          body("url", "string", "The URL that receives the POST requests (max 500 characters).", {
            required: true,
            format: "uri",
          }),
          body("events", "array<string>", "Events to subscribe to.", { enum: WEBHOOK_EVENTS }),
          body("description", "string", "A note for yourself (max 200 characters)."),
        ],
        requestExample: { url: "https://yourapp.com/webhook", events: ["contact.created", "campaign.completed"] },
        responseStatus: 201,
        responseExample: { ...WEBHOOK, description: null, secret: "whsec_4f9a1c0b7d2e48f6a3b5c9d1e0f7a2b4c6d8e0f1a3b5c7d9" },
      },
      {
        id: "webhooks.delete",
        method: "DELETE",
        path: "/api/v1/webhooks/{id}",
        summary: "Remove a webhook endpoint.",
        scope: "webhooks:write",
        params: [idParam("id", "The webhook endpoint id.")],
        responseStatus: 200,
        responseExample: { ok: true },
      },
    ],
  },
  {
    id: "ai-chatbots",
    title: "AI Chatbots",
    description: "List your chatbots and ask one a question from your own app.",
    endpoints: [
      {
        id: "ai.chatbots.list",
        method: "GET",
        path: "/api/v1/ai/chatbots",
        summary: "List chatbots.",
        scope: "ai:read",
        params: [],
        responseStatus: 200,
        responseExample: {
          data: [{ id: 2, name: "Support Bot", enabled: true, kb_id: 4, channels: ["whatsapp"], created_at: TS }],
        },
        paginated: false,
      },
      {
        id: "ai.chatbots.chat",
        method: "POST",
        path: "/api/v1/ai/chatbots/{id}/chat",
        summary: "Send a message to a chatbot and get its reply.",
        description:
          "Stateless: pass earlier turns in history to keep context. Uses the chatbot's knowledge base and counts against the plan's AI token limit.",
        scope: "ai:write",
        params: [
          idParam("id", "The chatbot id."),
          body("message", "string", "The user's message (max 4000 characters).", { required: true }),
          body("contact_id", "integer", "Contact the chat is about, if any."),
          body("history", "array<object>", "Earlier turns, each { role: user | assistant, content: string }."),
        ],
        requestExample: { message: "What is your refund policy?", history: [] },
        responseStatus: 200,
        responseExample: { reply: "Our refund policy is 30 days.", tokens_used: 312 },
      },
    ],
  },
  {
    id: "ai-knowledge-bases",
    title: "AI Knowledge Bases",
    description: "Manage the knowledge bases and documents your chatbots answer from.",
    endpoints: [
      {
        id: "ai.kb.list",
        method: "GET",
        path: "/api/v1/ai/knowledge-bases",
        summary: "List knowledge bases with their document counts.",
        scope: "ai:read",
        params: [],
        responseStatus: 200,
        responseExample: { data: [KNOWLEDGE_BASE] },
        paginated: false,
      },
      {
        id: "ai.kb.create",
        method: "POST",
        path: "/api/v1/ai/knowledge-bases",
        summary: "Create a knowledge base.",
        scope: "ai:write",
        params: [
          body("name", "string", "Knowledge base name (max 128 characters).", { required: true }),
          body("embedding_model", "string", "Embedding model to use. Defaults to the platform model."),
        ],
        requestExample: { name: "Help Center" },
        responseStatus: 201,
        responseExample: { ...KNOWLEDGE_BASE, documents_count: null },
      },
      {
        id: "ai.kb.get",
        method: "GET",
        path: "/api/v1/ai/knowledge-bases/{id}",
        summary: "Retrieve a knowledge base and its documents.",
        scope: "ai:read",
        params: [idParam("id", "The knowledge base id.")],
        responseStatus: 200,
        responseExample: { ...KNOWLEDGE_BASE, documents: [{ ...KB_DOCUMENT, status: "indexed" }] },
      },
      {
        id: "ai.kb.documents.add",
        method: "POST",
        path: "/api/v1/ai/knowledge-bases/{id}/documents",
        summary: "Add a document to a knowledge base and queue it for indexing.",
        description: "source_ref is required for every source type except text.",
        scope: "ai:write",
        params: [
          idParam("id", "The knowledge base id."),
          body("source_type", "string", "Where the content comes from.", {
            required: true,
            enum: ["file", "url", "text", "sitemap", "faq"],
          }),
          body("source_ref", "string", "The URL, sitemap URL or stored file path (max 512 characters)."),
          body("title", "string", "Display title (max 256 characters)."),
        ],
        requestExample: { source_type: "url", source_ref: "https://example.com/faq" },
        responseStatus: 201,
        responseExample: { ...KB_DOCUMENT, title: null },
      },
      {
        id: "ai.kb.documents.remove",
        method: "DELETE",
        path: "/api/v1/ai/knowledge-bases/{kbId}/documents/{docId}",
        summary: "Remove a document and its indexed chunks.",
        scope: "ai:write",
        params: [idParam("kbId", "The knowledge base id."), idParam("docId", "The document id.")],
        responseStatus: 200,
        responseExample: { ok: true },
      },
    ],
  },
  {
    id: "automations",
    title: "Automations",
    description: "List automations and start one for a specific contact.",
    endpoints: [
      {
        id: "automations.list",
        method: "GET",
        path: "/api/v1/automations",
        summary: "List automations.",
        scope: "automations:write",
        params: [],
        responseStatus: 200,
        responseExample: {
          data: [
            { id: 3, name: "Welcome series", status: "active", trigger_type: "contact_created", run_count: 57, created_at: TS },
          ],
        },
        paginated: false,
      },
      {
        id: "automations.trigger",
        method: "POST",
        path: "/api/v1/automations/{id}/trigger",
        summary: "Start an automation run for a contact.",
        description:
          "Returns 422 when the automation is not active or a run for the same contact is already in progress.",
        scope: "automations:write",
        params: [
          idParam("id", "The automation id."),
          body("contact_id", "integer", "The contact to run the automation for.", { required: true }),
        ],
        requestExample: { contact_id: 42 },
        responseStatus: 201,
        responseExample: { run_id: 1, automation_id: 3, contact_id: 42, status: "pending" },
      },
    ],
  },
  {
    id: "social",
    title: "Social",
    description: "Publish or schedule posts to your connected social accounts.",
    endpoints: [
      {
        id: "social.accounts",
        method: "GET",
        path: "/api/v1/social/accounts",
        summary: "List active connected social accounts.",
        scope: "social:write",
        params: [],
        responseStatus: 200,
        responseExample: {
          data: [{ id: 1, network: "facebook", name: "Acme Store", picture_url: null, created_at: TS }],
        },
        paginated: false,
      },
      {
        id: "social.posts.create",
        method: "POST",
        path: "/api/v1/social/posts",
        summary: "Publish a post now or schedule it for later.",
        description:
          "Without scheduled_at the post is published immediately. Counts against the plan's monthly social post limit.",
        scope: "social:write",
        params: [
          body("body", "string", "Post text (max 5000 characters).", { required: true }),
          body("account_ids", "array<integer>", "Ids of the social accounts to post to. At least one.", { required: true }),
          body("title", "string", "Optional title, for networks that support one (max 256 characters)."),
          body("media_urls", "array<string>", "Public URLs of images or videos to attach."),
          body("scheduled_at", "string", "When to publish. Must be in the future.", { format: "date-time" }),
        ],
        requestExample: { body: "Check out our sale!", account_ids: [1, 2], scheduled_at: "2026-05-01T10:00:00Z" },
        responseStatus: 201,
        responseExample: { id: 15, status: "scheduled", scheduled_at: "2026-05-01T10:00:00+00:00", created_at: TS },
      },
    ],
  },
]

/** Quickstart steps (Docs.jsx quickstart tab). `{BASE_URL}` / `{TOKEN}` are substituted by the page. */
export const API_QUICKSTART: { title: string; description: string; curl: string }[] = [
  {
    title: "Authenticate",
    description: "Send your token as a bearer token. This call returns the user it belongs to.",
    curl: `curl -H "Authorization: Bearer {TOKEN}" \\
     -H "Accept: application/json" \\
     {BASE_URL}/me`,
  },
  {
    title: "Create a contact",
    description: "Needs the contacts:write scope. The new contact comes back under data.",
    curl: `curl -X POST \\
     -H "Authorization: Bearer {TOKEN}" \\
     -H "Accept: application/json" \\
     -H "Content-Type: application/json" \\
     -d '{"phone_e164":"+8801700000001","first_name":"Rahim","opt_in_whatsapp":true}' \\
     {BASE_URL}/contacts`,
  },
  {
    title: "Send a message",
    description: "Needs the messages:write scope. Use the contact id from the previous step.",
    curl: `curl -X POST \\
     -H "Authorization: Bearer {TOKEN}" \\
     -H "Accept: application/json" \\
     -H "Content-Type: application/json" \\
     -d '{"contact_id":42,"channel":"whatsapp","body":"Hello from the API!"}' \\
     {BASE_URL}/messages/send`,
  },
  {
    title: "Subscribe to a webhook",
    description: "Needs the webhooks:write scope. Store the secret from the response, it is shown only once.",
    curl: `curl -X POST \\
     -H "Authorization: Bearer {TOKEN}" \\
     -H "Accept: application/json" \\
     -H "Content-Type: application/json" \\
     -d '{"url":"https://yourapp.com/webhook","events":["contact.created","campaign.completed"]}' \\
     {BASE_URL}/webhooks`,
  },
]

/** Scopes table rows — order and wording come from ApiAbilities (constants.ts). */
export const API_SCOPES: { scope: string; label: string }[] = TOKEN_ABILITIES.map((scope) => ({
  scope,
  label: TOKEN_ABILITY_LABELS[scope],
}))

/** Error bodies the API returns, keyed by HTTP status. */
export const API_ERRORS: { status: number; title: string; description: string; example: unknown }[] = [
  {
    status: 401,
    title: "Unauthenticated",
    description: "The token is missing, revoked or expired.",
    example: { message: "Unauthenticated." },
  },
  {
    status: 402,
    title: "Plan limit reached",
    description: "The workspace used up a plan allowance, e.g. campaigns per month.",
    example: { error: "Plan limit reached.", upgrade_required: true, limit: 10, current: 10, key: "campaigns_per_month" },
  },
  {
    status: 403,
    title: "Missing scope",
    description: "The token is valid but was not granted the scope the endpoint needs.",
    example: {
      error: "Forbidden. This token does not have the required scope.",
      required_scope: "contacts:write",
    },
  },
  {
    status: 404,
    title: "Not found",
    description: "The resource does not exist in the token's workspace.",
    example: { error: "Contact not found." },
  },
  {
    status: 422,
    title: "Validation failed",
    description: "One or more fields are invalid. Business rule failures use the { error } shape with the same status.",
    example: {
      message: "The name field is required.",
      errors: { name: ["The name field is required."] },
    },
  },
  {
    status: 429,
    title: "Too many requests",
    description: "The rate limit was exceeded. Wait for the number of seconds in the Retry-After header.",
    example: { message: "Too Many Attempts." },
  },
]

export function allEndpoints(): ApiEndpoint[] {
  return API_CATALOGUE.flatMap((s) => s.endpoints)
}

/** Replace `{BASE_URL}` / `{TOKEN}` in a string. `apiBaseUrl` includes `/api/v1`. */
export function fillPlaceholders(text: string, apiBaseUrl: string, token = "<your_token>"): string {
  return text.replaceAll("{BASE_URL}", apiBaseUrl).replaceAll("{TOKEN}", token)
}

/** Pretty JSON for an example payload, with placeholders substituted. */
export function renderExample(value: unknown, apiBaseUrl: string): string {
  return fillPlaceholders(JSON.stringify(value, null, 2), apiBaseUrl)
}

// ── OpenAPI ───────────────────────────────────────────────────────────────────

function schemaForType(type: string): Record<string, unknown> {
  const array = /^array<(.+)>$/.exec(type)
  if (array) return { type: "array", items: schemaForType(array[1]) }
  if (["string", "integer", "number", "boolean", "object"].includes(type)) return { type }
  return {}
}

function schemaForParam(p: ApiParam): Record<string, unknown> {
  const schema = schemaForType(p.type)
  if (p.format) schema.format = p.format
  if (p.enum) {
    if (schema.type === "array") schema.items = { ...(schema.items as object), enum: [...p.enum] }
    else schema.enum = [...p.enum]
  }
  return schema
}

function deepFill<T>(value: T, apiBaseUrl: string): T {
  const escaped = JSON.stringify(apiBaseUrl).slice(1, -1)
  return JSON.parse(JSON.stringify(value).replaceAll("{BASE_URL}", escaped)) as T
}

const STATUS_TEXT: Record<number, string> = { 200: "OK", 201: "Created" }

/**
 * OpenAPI 3.1 document for the public API. `baseUrl` is the app origin
 * (`APP_URL`); paths are absolute (`/api/v1/...`).
 */
export function buildOpenApiDocument(opts: { baseUrl: string; appName: string }): Record<string, unknown> {
  const origin = opts.baseUrl.replace(/\/+$/, "")
  const apiBase = `${origin}${API_BASE_PATH}`
  const errorRef = (status: number) => ({ $ref: `#/components/responses/Error${status}` })

  const paths: Record<string, Record<string, unknown>> = {}
  for (const section of API_CATALOGUE) {
    for (const ep of section.endpoints) {
      const bodyParams = ep.params.filter((p) => p.in === "body")
      const hasPathParams = ep.params.some((p) => p.in === "path")

      const responses: Record<string, unknown> = {
        [String(ep.responseStatus)]: {
          description: STATUS_TEXT[ep.responseStatus] ?? "Success",
          content: {
            "application/json": {
              schema: { type: "object" },
              example: deepFill(ep.responseExample, apiBase),
            },
          },
        },
        "401": errorRef(401),
        "429": errorRef(429),
      }
      if (ep.scope) responses["403"] = errorRef(403)
      if (hasPathParams) responses["404"] = errorRef(404)
      if (bodyParams.length > 0) responses["422"] = errorRef(422)

      const operation: Record<string, unknown> = {
        operationId: ep.id,
        tags: [section.title],
        summary: ep.summary,
        ...(ep.description ? { description: ep.description } : {}),
        security: [{ bearerAuth: [] }],
        "x-required-scope": ep.scope,
        ...(ep.paginated ? { "x-pagination": ep.paginated } : {}),
        parameters: ep.params
          .filter((p) => p.in !== "body")
          .map((p) => ({
            name: p.name,
            in: p.in,
            required: p.in === "path" ? true : !!p.required,
            description: p.description,
            schema: schemaForParam(p),
          })),
        responses,
      }

      if (bodyParams.length > 0) {
        const required = bodyParams.filter((p) => p.required).map((p) => p.name)
        operation.requestBody = {
          required: required.length > 0,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: Object.fromEntries(
                  bodyParams.map((p) => [p.name, { ...schemaForParam(p), description: p.description }])
                ),
                ...(required.length > 0 ? { required } : {}),
              },
              ...(ep.requestExample !== undefined ? { example: ep.requestExample } : {}),
            },
          },
        }
      }

      paths[ep.path] ??= {}
      paths[ep.path][ep.method.toLowerCase()] = operation
    }
  }

  return {
    openapi: "3.1.0",
    info: {
      title: `${opts.appName} REST API`,
      version: "1.0.0",
      description:
        `Public REST API for ${opts.appName}. Authenticate with a personal access token sent as a bearer token. ` +
        `Requests are limited to ${API_RATE_LIMITS.perMinute} per minute; a 429 response carries a Retry-After header.`,
    },
    servers: [{ url: origin }],
    tags: API_CATALOGUE.map((s) => ({ name: s.title, description: s.description })),
    security: [{ bearerAuth: [] }],
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          description: "Personal access token created on the API tokens page or with POST /api/v1/tokens.",
        },
      },
      responses: Object.fromEntries(
        API_ERRORS.map((e) => [
          `Error${e.status}`,
          {
            description: `${e.title}. ${e.description}`,
            content: { "application/json": { schema: { type: "object" }, example: e.example } },
          },
        ])
      ),
    },
    "x-scopes": Object.fromEntries(API_SCOPES.map((s) => [s.scope, s.label])),
  }
}

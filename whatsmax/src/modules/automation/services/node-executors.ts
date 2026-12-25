import { randomUUID } from "crypto"
import type { ChannelAccount, Contact, Conversation, Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { decryptJson } from "@/lib/crypto"
import { dispatch, QUEUES } from "@/lib/queue"
import { tryRedis } from "@/lib/redis"
import { env } from "@/lib/env"
import { notifyUsers } from "@/lib/notifications"
import { renderAutomationEmail } from "./email-layout"
import { broadcast, CHANNELS, EVENTS } from "@/lib/pusher"
import { getDriver } from "@/modules/inbox/services/channel-driver"
import { resolveRecipientAddress } from "@/modules/inbox/services/channel-registry"
import { logConversationChanges, logConversationCreated } from "@/modules/inbox/services/activity"
import { getSmsDriver } from "@/modules/broadcasting/services/sms-driver"
import { runChatbotForApi } from "@/modules/ai/services/chatbot-runner"
import { llmChat } from "@/modules/ai/services/llm/gateway"
import type { LlmMessage } from "@/modules/ai/services/llm/providers"
import { GoogleClient } from "@/modules/integrations/google-client"
import { getPath } from "../webhook-payload"
import { describeBlockedUrl } from "@/lib/ssrf-guard"

/**
 * Node executors — the Next.js port of AutomationEngine's per-node executor
 * methods (app/Modules/Automation/Services/AutomationEngine.php). Every executor
 * performs its real side effect (channel send, tag write, webhook call, AI call,
 * Google Workspace API, …) and returns a NodeResult. The graph walker in
 * ./engine.ts merges `context_update`, follows `branch`, and honours `waiting`.
 *
 * Node types that need an integration not yet ported degrade gracefully (log +
 * skip / error) so a run never crashes.
 */

// ─── Types ──────────────────────────────────────────────────────────────────

export type NodeStatus = "ok" | "error" | "skipped" | "waiting"

export interface NodeResult {
  status?: NodeStatus
  message?: string
  output?: Record<string, unknown> | null
  branch?: string | null
  context_update?: Record<string, unknown>
}

/** Normalised edge — accepts the builder's {from,to,branch} or the generator's {source,target,sourceHandle}. */
export interface RawEdge {
  from?: string
  to?: string
  branch?: string | null
  source?: string
  target?: string
  sourceHandle?: string | null
}

export function edgeSource(e: RawEdge): string | null {
  return e.from ?? e.source ?? null
}
export function edgeTarget(e: RawEdge): string | null {
  return e.to ?? e.target ?? null
}
export function edgeHandle(e: RawEdge): string | null {
  const raw = e.branch ?? e.sourceHandle ?? null
  if (raw == null) return null
  // The old linear builder wrote yes/no; the canvas builder and the engine both
  // speak true/false. Normalise so legacy graphs keep branching correctly.
  if (raw === "yes") return "true"
  if (raw === "no") return "false"
  return raw
}

/**
 * The run context handed to every executor. Mirrors the fields AutomationEngine
 * reads off the Eloquent AutomationRun + its automation relation.
 */
export interface ExecRun {
  id: number
  contactId: number | null
  workspaceId: number
  automationId: number
  automationUuid: string
  automationName: string
  edges: RawEdge[]
  /** Set by the walker to the id of the node currently executing. */
  currentNodeId: string | null
}

type Ctx = Record<string, unknown>
type Data = Record<string, unknown>

/**
 * Channels an automation can send on. Telegram is here for the same reason
 * Messenger and Instagram are: the thread already exists in the inbox, so a
 * follow-up node can reply into it.
 */
const SUPPORTED_CHANNELS = ["whatsapp", "messenger", "instagram", "telegram", "sms"] as const

// ─── Token replacement ──────────────────────────────────────────────────────

function fullName(contact: Contact): string {
  return [contact.first_name, contact.last_name].filter(Boolean).join(" ").trim()
}

/** Resolve a {{contact.<key>}} token against a Contact row. */
function contactToken(contact: Contact, key: string): string {
  switch (key) {
    case "name":
      return fullName(contact)
    case "phone":
    case "phone_e164":
      return contact.phone_e164 ?? ""
    case "first_name":
      return contact.first_name ?? ""
    case "last_name":
      return contact.last_name ?? ""
    case "email":
      return contact.email ?? ""
    case "language":
      return contact.language ?? ""
    case "country":
      return contact.country ?? ""
    default: {
      const custom = (contact.custom_fields ?? {}) as unknown as Record<string, unknown>
      return custom[key] != null ? String(custom[key]) : ""
    }
  }
}

/**
 * Read a context key, falling back to a dotted path lookup.
 *
 * Webhook runs put the whole platform payload in the context, so a flow needs
 * `{{context.payload.customer.email}}`. The flat key is tried first (the
 * webhook intake pre-flattens, and a literal dotted key must keep winning),
 * then the path is walked into nested objects/arrays.
 */
function contextValue(context: Ctx, key: string): unknown {
  const direct = context[key]
  if (direct !== undefined) return direct
  return key.includes(".") || key.includes("[") ? getPath(context, key) : undefined
}

/** Render {{contact.*}} and {{context.*}} tokens (mirrors AutomationEngine::renderTokens). */
export function renderTokens(template: string, contact: Contact | null, context: Ctx): string {
  let out = String(template ?? "")
  if (contact) {
    out = out.replace(/\{\{contact\.(\w+)\}\}/g, (_m, key: string) => contactToken(contact, key))
  }
  // Dotted/indexed paths are allowed after `context.` — see contextValue.
  out = out.replace(/\{\{context\.([\w.[\]]+?)\}\}/g, (_m, key: string) => {
    const v = contextValue(context, key)
    if (v == null) return ""
    return typeof v === "object" ? JSON.stringify(v) : String(v)
  })
  return out
}

// ─── Condition evaluation ───────────────────────────────────────────────────

const NEGATIVE_OPERATORS = new Set(["not_equals", "not_contains", "not_exists"])

async function evaluateSingle(
  data: Data,
  contact: Contact | null,
  context: Ctx
): Promise<boolean> {
  const field = data.field != null ? String(data.field) : null
  const operator = data.operator != null ? String(data.operator) : "equals"
  const value = data.value ?? null

  // Tag membership is a boolean check, not a value comparison.
  if (field === "contact.tag") {
    let has = false
    if (contact && value != null) {
      const tag = await prisma.contactTag.findFirst({
        where: { workspace_id: contact.workspace_id, name: String(value) },
        select: { id: true },
      })
      has = tag
        ? (await prisma.contactTagPivot.count({
            where: { contact_id: contact.id, tag_id: tag.id },
          })) > 0
        : false
    }
    return NEGATIVE_OPERATORS.has(operator) ? !has : has
  }

  // Resolve the actual value from the contact, the inbound message, or the context.
  let actual: unknown = null
  if (field === "contact.name") actual = contact ? fullName(contact) : null
  else if (field && field.startsWith("contact.")) actual = contact ? contactToken(contact, field.slice(8)) : null
  else if (field === "message.body") actual = context.message_body ?? null
  else if (field && field.startsWith("context.")) actual = contextValue(context, field.slice(8)) ?? null
  else if (field) actual = contextValue(context, field) ?? null

  const a = actual == null ? "" : String(actual)
  const v = value == null ? "" : String(value)

  switch (operator) {
    case "equals":
      return a === v
    case "not_equals":
      return a !== v
    case "contains":
      return value != null && a.includes(v)
    case "not_contains":
      return value == null || !a.includes(v)
    case "exists":
      return actual !== null && actual !== "" && actual !== false
    case "not_exists":
      return actual === null || actual === "" || actual === false
    case "gt":
      return Number(actual) > Number(value)
    case "lt":
      return Number(actual) < Number(value)
    default:
      return false
  }
}

/**
 * Evaluate a condition node. Supports a single {field,operator,value} (Laravel
 * shape) OR a grouped `conditions: [...]` array combined with `match: all|any`
 * (AND/OR) for the richer builder condition editor.
 */
export async function evaluateCondition(
  data: Data,
  contact: Contact | null,
  context: Ctx
): Promise<boolean> {
  const group = data.conditions
  if (Array.isArray(group) && group.length > 0) {
    const mode = String(data.match ?? data.logic ?? "all").toLowerCase()
    const results = await Promise.all(
      group.map((c) => evaluateSingle((c ?? {}) as Data, contact, context))
    )
    return mode === "any" || mode === "or" ? results.some(Boolean) : results.every(Boolean)
  }
  return evaluateSingle(data, contact, context)
}

function conditionResult(passed: boolean, data: Data): NodeResult {
  return {
    status: "ok",
    branch: passed ? "true" : "false",
    message: `Condition: ${String(data.field ?? "")} ${String(data.operator ?? "equals")} ${String(
      data.value ?? ""
    )} → ${passed ? "true" : "false"}`,
  }
}

// ─── Parsing helpers ────────────────────────────────────────────────────────

export function toList(v: unknown): string[] {
  if (Array.isArray(v)) {
    return v.map((x) => String(x).trim()).filter((x) => x !== "")
  }
  if (typeof v === "string" && v !== "") {
    return v
      .split(/[\r\n,]+/)
      .map((x) => x.trim())
      .filter((x) => x !== "")
  }
  return []
}

function toLines(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x))
  return String(v ?? "").split(/\r\n|\r|\n/)
}

interface ListRow {
  title: string
  description: string
}

export function parseRows(v: unknown): ListRow[] {
  const rows: ListRow[] = []
  if (Array.isArray(v)) {
    for (const r of v) {
      if (r && typeof r === "object") {
        const o = r as Data
        const title = String(o.title ?? "").trim()
        if (title === "") continue
        rows.push({ title, description: String(o.description ?? "").trim() })
      } else {
        const title = String(r ?? "").trim()
        if (title !== "") rows.push({ title, description: "" })
      }
    }
  } else if (typeof v === "string") {
    for (const line of v.split(/\r\n|\r|\n/)) {
      const t = line.trim()
      if (t === "") continue
      const [title, desc = ""] = t.split("|", 2)
      const tt = title.trim()
      if (tt !== "") rows.push({ title: tt, description: desc.trim() })
    }
  }
  return rows
}

interface SeqStep {
  kind: "text" | "media"
  body?: string
  media_type?: string
  link?: string
  caption?: string | null
}

const MEDIA_TYPES = ["image", "video", "document", "audio"]

export function parseSteps(v: unknown): SeqStep[] {
  const steps: SeqStep[] = []
  if (Array.isArray(v)) {
    for (const s of v) {
      if (!s || typeof s !== "object") {
        const t = String(s ?? "").trim()
        if (t !== "") steps.push({ kind: "text", body: t })
        continue
      }
      const o = s as Data
      const kind = o.kind === "media" ? "media" : "text"
      if (kind === "media") {
        if (!o.link) continue
        steps.push({
          kind: "media",
          media_type: MEDIA_TYPES.includes(String(o.media_type)) ? String(o.media_type) : "image",
          link: String(o.link),
          caption: o.caption != null ? String(o.caption) : null,
        })
      } else if (String(o.body ?? "").trim() !== "") {
        steps.push({ kind: "text", body: String(o.body) })
      }
    }
  } else if (typeof v === "string") {
    for (const line of v.split(/\r\n|\r|\n/)) {
      const t = line.trim()
      if (t === "") continue
      const parts = t.split("|")
      const head = parts[0].trim().toLowerCase()
      if (MEDIA_TYPES.includes(head)) {
        steps.push({
          kind: "media",
          media_type: head,
          link: (parts[1] ?? "").trim(),
          caption: parts[2] != null ? parts[2].trim() : null,
        })
      } else {
        const body = head === "text" ? t.slice(t.indexOf("|") + 1).trim() : t
        if (body !== "") steps.push({ kind: "text", body })
      }
    }
  }
  return steps
}

function parseReplacements(v: unknown, contact: Contact | null, context: Ctx): Record<string, string> {
  const out: Record<string, string> = {}
  const render = (s: unknown) => (contact ? renderTokens(String(s ?? ""), contact, context) : String(s ?? ""))
  if (Array.isArray(v)) {
    for (const item of v) {
      if (item && typeof item === "object" && "key" in (item as Data)) {
        const o = item as Data
        out[String(o.key)] = render(o.value ?? "")
      }
    }
  } else if (v && typeof v === "object") {
    for (const [k, val] of Object.entries(v as Data)) out[k] = render(val)
  } else if (typeof v === "string" && v.trim() !== "") {
    try {
      const decoded = JSON.parse(v)
      if (decoded && typeof decoded === "object") {
        for (const [k, val] of Object.entries(decoded as Data)) out[k] = render(val)
        return out
      }
    } catch {
      /* fall through to key=value lines */
    }
    for (const line of v.split(/\r\n|\r|\n/)) {
      if (!line.includes("=")) continue
      const [k, val = ""] = line.split("=", 2)
      const key = k.trim()
      if (key !== "") out[key] = render(val.trim())
    }
  }
  return out
}

function decodeJsonField(v: unknown, contact: Contact | null, context: Ctx): Record<string, unknown> {
  if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>
  if (typeof v !== "string" || v.trim() === "") return {}
  const rendered = contact ? renderTokens(v, contact, context) : v
  try {
    const decoded = JSON.parse(rendered)
    return decoded && typeof decoded === "object" ? (decoded as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

// ─── Interactive payload builders ───────────────────────────────────────────

function buttonInteractive(body: string, titles: string[]): Record<string, unknown> {
  const buttons = titles.slice(0, 3).map((title, i) => ({
    type: "reply",
    reply: { id: `btn_${i + 1}`, title: title.slice(0, 20) },
  }))
  return { type: "button", body: { text: body.slice(0, 1024) }, action: { buttons } }
}

function listInteractive(
  body: string,
  buttonLabel: string,
  sectionTitle: string,
  rows: ListRow[]
): Record<string, unknown> {
  const items = rows.slice(0, 10).map((row, i) => {
    const item: Record<string, unknown> = { id: `row_${i + 1}`, title: row.title.slice(0, 24) }
    if (row.description) item.description = row.description.slice(0, 72)
    return item
  })
  return {
    type: "list",
    body: { text: body.slice(0, 1024) },
    action: {
      button: (buttonLabel || "Menu").slice(0, 20),
      sections: [{ title: (sectionTitle || "Options").slice(0, 24), rows: items }],
    },
  }
}

// ─── Contact & channel resolution ───────────────────────────────────────────

/**
 * Meta stamped on every conversation activity row an automation writes. Laravel
 * logs these from the Conversation model hooks with `auth()->user()` = null;
 * the port has no model events, so executors log explicitly and record which
 * flow made the change.
 */
export function automationActivityMeta(run: Pick<ExecRun, "automationId" | "automationName">): {
  source: "automation"
  automation_id: number
  automation_name: string
} {
  return { source: "automation", automation_id: run.automationId, automation_name: run.automationName }
}

function loadContact(run: ExecRun): Promise<Contact | null> {
  if (!run.contactId) return Promise.resolve(null)
  return prisma.contact.findFirst({ where: { id: run.contactId, workspace_id: run.workspaceId } })
}

function pickChannel(data: Data): string {
  const channel = String(data.channel ?? "whatsapp")
  return (SUPPORTED_CHANNELS as readonly string[]).includes(channel) ? channel : "whatsapp"
}

type ChannelAccountRow = ChannelAccount
type ConversationRow = Conversation

async function resolveOrCreateConversation(
  run: ExecRun,
  contact: Contact,
  account: ChannelAccountRow,
  channel: string
): Promise<ConversationRow> {
  const existing = await prisma.conversation.findFirst({
    where: {
      workspace_id: account.workspace_id,
      channel_account_id: account.id,
      contact_id: contact.id,
    },
  })
  if (existing) return existing
  const conversation = await prisma.conversation.create({
    data: {
      uuid: randomUUID(),
      workspace_id: account.workspace_id,
      channel_account_id: account.id,
      contact_id: contact.id,
      status: "open",
      unread_count: 0,
      external_thread_id: ["whatsapp", "sms"].includes(channel) ? contact.phone_e164 : null,
    },
  })
  // Conversation::created hook → ConversationActivity::log('created')
  await logConversationCreated(conversation, null, automationActivityMeta(run))
  return conversation
}

interface ChannelTarget {
  account: ChannelAccountRow | null
  conversation: ConversationRow | null
  error: string | null
  soft: boolean
}

async function resolveChannelTarget(
  workspaceId: number,
  contact: Contact,
  channel: string
): Promise<ChannelTarget> {
  const conversation = await prisma.conversation.findFirst({
    where: {
      workspace_id: workspaceId,
      contact_id: contact.id,
      channelAccount: { channel: channel as never, status: "active" },
    },
    orderBy: { last_message_at: "desc" },
    include: { channelAccount: true },
  })
  if (conversation && conversation.channelAccount) {
    const { channelAccount, ...convo } = conversation
    return { account: channelAccount, conversation: convo as ConversationRow, error: null, soft: false }
  }

  // Messenger / Instagram / Telegram cannot be initiated proactively: all three
  // address a thread rather than a phone number, and that thread only exists
  // once the contact has written in.
  if (channel === "messenger" || channel === "instagram" || channel === "telegram") {
    return {
      account: null,
      conversation: null,
      soft: true,
      error: `No open ${channel} conversation with this contact — a ${channel} thread can only start after the contact messages first.`,
    }
  }

  const account = await prisma.channelAccount.findFirst({
    where: { workspace_id: workspaceId, channel: channel as never, status: "active" },
    orderBy: { id: "asc" },
  })
  if (!account) {
    return { account: null, conversation: null, soft: false, error: `No active ${channel} channel account in this workspace.` }
  }
  return { account, conversation: null, error: null, soft: false }
}

// ─── Shared send helpers ────────────────────────────────────────────────────

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

async function broadcastMessage(conversation: ConversationRow, message: { id: number; direction: string; type: string; body: string | null; status: string; sent_at: Date | null }): Promise<void> {
  try {
    await broadcast(CHANNELS.conversation(conversation.uuid), EVENTS.messageSent, {
      id: message.id,
      conversation_id: conversation.id,
      conversation_uuid: conversation.uuid,
      direction: message.direction,
      type: message.type,
      body: message.body,
      status: message.status,
      sent_at: message.sent_at,
    })
    await broadcast(CHANNELS.workspace(conversation.workspace_id), EVENTS.conversationUpdated, {
      conversation_uuid: conversation.uuid,
    })
  } catch (e) {
    console.warn("[automation] realtime broadcast failed:", (e as Error).message)
  }
}

/**
 * Create + send an outbound message on any supported channel, routed to the
 * correct account/conversation. Mirrors AutomationEngine::dispatchMessage.
 */
async function dispatchMessage(
  run: ExecRun,
  channel: string,
  type: string,
  body: string | null,
  payload: Record<string, unknown> | null,
  sentBy: "automation" | "bot" = "automation"
): Promise<NodeResult> {
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }
  const ch = (SUPPORTED_CHANNELS as readonly string[]).includes(channel) ? channel : "whatsapp"

  if (ch === "sms") return dispatchSms(run, contact, body ?? "", sentBy)

  const target = await resolveChannelTarget(run.workspaceId, contact, ch)
  if (target.error) return { status: target.soft ? "skipped" : "error", message: target.error }

  const account = target.account!
  const conversation = target.conversation ?? (await resolveOrCreateConversation(run, contact, account, ch))

  const message = await prisma.message.create({
    data: {
      conversation_id: conversation.id,
      direction: "out",
      channel: ch,
      type: type as never,
      body,
      payload: (payload ?? undefined) as never,
      status: "queued",
      sent_by: sentBy,
      sent_at: new Date(),
    },
  })

  try {
    const to = resolveRecipientAddress(ch, conversation, contact)
    const providerId = await getDriver(ch).send({
      channelAccount: account,
      to,
      type,
      body,
      payload,
    })
    const updated = await prisma.message.update({
      where: { id: message.id },
      data: { status: "sent", provider_message_id: providerId },
    })
    await prisma.conversation.update({ where: { id: conversation.id }, data: { last_message_at: new Date() } })
    await broadcastMessage(conversation, updated)
    return { status: "ok", message: `${cap(ch)} message sent.`, output: { message_id: message.id } }
  } catch (e) {
    await prisma.message.update({
      where: { id: message.id },
      data: { status: "failed", error_json: { message: (e as Error).message } as never },
    })
    return { status: "error", message: `${cap(ch)} send failed: ${(e as Error).message}` }
  }
}

/** Send an SMS through the workspace's default SMS provider config. */
/** Conversation::firstOrCreate([...channel_account_id => null]) create branch, with its `created` activity. */
async function createUnattachedSmsConversation(run: ExecRun, contact: Contact): Promise<ConversationRow> {
  const conversation = await prisma.conversation.create({
    data: {
      uuid: randomUUID(),
      workspace_id: run.workspaceId,
      contact_id: contact.id,
      channel_account_id: null,
      status: "open",
      unread_count: 0,
      external_thread_id: contact.phone_e164,
    },
  })
  await logConversationCreated(conversation, null, automationActivityMeta(run))
  return conversation
}

async function dispatchSms(run: ExecRun, contact: Contact, text: string, sentBy: string): Promise<NodeResult> {
  if (!contact.phone_e164) return { status: "skipped", message: "Contact has no phone number for SMS." }

  const config = await prisma.smsProviderConfig.findFirst({
    where: { workspace_id: run.workspaceId },
    orderBy: [{ is_default: "desc" }, { id: "asc" }],
  })
  if (!config) return { status: "error", message: "No SMS provider configured for this workspace." }
  const creds = decryptJson<Record<string, string>>(config.credentials) ?? {}

  const account = await prisma.channelAccount.findFirst({
    where: { workspace_id: run.workspaceId, channel: "sms" as never, status: "active" },
    orderBy: { id: "asc" },
  })
  const conversation = account
    ? await resolveOrCreateConversation(run, contact, account, "sms")
    : (await prisma.conversation.findFirst({
        where: { workspace_id: run.workspaceId, contact_id: contact.id, channel_account_id: null },
      })) ??
      (await createUnattachedSmsConversation(run, contact))

  const message = await prisma.message.create({
    data: {
      conversation_id: conversation.id,
      direction: "out",
      channel: "sms",
      type: "text",
      body: text,
      status: "queued",
      sent_by: sentBy as never,
      sent_at: new Date(),
    },
  })

  try {
    const result = await getSmsDriver(config.provider).send(
      contact.phone_e164,
      text,
      creds,
      config.sender_id ?? undefined
    )
    if (result.status !== "sent") throw new Error("SMS provider rejected the message.")
    const updated = await prisma.message.update({
      where: { id: message.id },
      data: { status: "sent", provider_message_id: result.id },
    })
    await prisma.conversation.update({ where: { id: conversation.id }, data: { last_message_at: new Date() } })
    await broadcastMessage(conversation, updated)
    return { status: "ok", message: "SMS sent.", output: { message_id: message.id } }
  } catch (e) {
    await prisma.message.update({
      where: { id: message.id },
      data: { status: "failed", error_json: { message: (e as Error).message } as never },
    })
    return { status: "error", message: `SMS send failed: ${(e as Error).message}` }
  }
}

function sendWhatsappPayload(
  run: ExecRun,
  type: string,
  body: string | null,
  payload: Record<string, unknown> | null,
  sentBy: "automation" | "bot" = "automation"
): Promise<NodeResult> {
  return dispatchMessage(run, "whatsapp", type, body, payload, sentBy)
}

function sendTextViaChannel(
  run: ExecRun,
  channel: string,
  text: string,
  sentBy: "automation" | "bot"
): Promise<NodeResult> {
  return dispatchMessage(run, channel, "text", text, null, sentBy)
}

// ─── Run creation (guarded trigger + dispatch execute) ───────────────────────

/** Run statuses that mean "this contact is currently inside the flow". */
export const ACTIVE_RUN_STATUSES = ["pending", "running", "waiting"] as const

/**
 * Best-effort Redis mutex — the port of `Cache::lock(key, ttl)` / `Cache::add`.
 * Returns a release token, `null` when somebody else holds the key, or
 * "unavailable" when Redis cannot be reached (callers then rely on the DB check
 * alone rather than dropping the trigger).
 */
export async function acquireLock(key: string, ttlSeconds: number): Promise<string | null> {
  const token = randomUUID()
  const res = await tryRedis<string | null>(
    (redis) => redis.set(key, token, "EX", ttlSeconds, "NX"),
    "unavailable"
  )
  if (res === "unavailable") return "unavailable"
  return res === "OK" ? token : null
}

export async function releaseLock(key: string, token: string): Promise<void> {
  if (token === "unavailable") return
  await tryRedis(
    (redis) =>
      redis.eval(
        "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
        1,
        key,
        token
      ),
    null
  )
}

export function hasActiveRun(automationId: number, contactId: number): Promise<boolean> {
  return prisma.automationRun
    .findFirst({
      where: {
        automation_id: automationId,
        contact_id: contactId,
        status: { in: [...ACTIVE_RUN_STATUSES] },
      },
      select: { id: true },
    })
    .then((row) => row !== null)
}

/**
 * Start a run for a contact. Mirrors AutomationEngine::triggerForContact.
 *
 * Returns null (and starts nothing) when the automation is not active or when
 * the contact already has a run in flight for it. One contact, one automation,
 * one run at a time: three quick messages must not deliver three copies of the
 * same flow, and a reply to an "Ask question" node resumes the parked run
 * instead of starting the flow over from the trigger.
 */
export async function triggerForContact(
  automation: { id: number; status: string },
  contactId: number,
  context: Ctx = {}
): Promise<number | null> {
  if (automation.status !== "active") return null

  // Atomic per contact+automation so two webhooks arriving together (parallel
  // workers, a retried delivery) cannot both pass the active-run check.
  const lockKey = `automation_trigger:${automation.id}:${contactId}`
  const token = await acquireLock(lockKey, 10)
  if (!token) return null

  let runId: number
  try {
    if (await hasActiveRun(automation.id, contactId)) return null
    const run = await prisma.automationRun.create({
      data: {
        automation_id: automation.id,
        contact_id: contactId,
        status: "pending",
        context: context as Prisma.InputJsonValue,
        started_at: new Date(),
      },
    })
    runId = run.id
  } finally {
    await releaseLock(lockKey, token)
  }

  await dispatch(QUEUES.automation, "execute", { runId })
  return runId
}

/**
 * Contactless run (webhook trigger without a matched contact) — there is no
 * contact to de-duplicate on. Mirrors AutomationTriggerListener::triggerWithoutContact.
 */
export async function triggerWithoutContact(automationId: number, context: Ctx = {}): Promise<number> {
  const run = await prisma.automationRun.create({
    data: {
      automation_id: automationId,
      contact_id: null,
      status: "pending",
      context: context as Prisma.InputJsonValue,
      started_at: new Date(),
    },
  })
  await dispatch(QUEUES.automation, "execute", { runId: run.id })
  return run.id
}

// ─── Node executors ─────────────────────────────────────────────────────────

function nextTargetFrom(run: ExecRun): string | null {
  const edge = run.edges.find((e) => edgeSource(e) === run.currentNodeId)
  return edge ? edgeTarget(edge) : null
}

async function executeWait(data: Data, run: ExecRun): Promise<NodeResult> {
  const amount = Math.max(0, Number(data.amount ?? 1) || 0)
  const unit = String(data.unit ?? "minutes")
  const minutes = unit === "hours" ? amount * 60 : unit === "days" ? amount * 1440 : amount

  const nextNodeId = nextTargetFrom(run)
  await prisma.automationRun.update({
    where: { id: run.id },
    data: { status: "waiting", resume_node_id: nextNodeId },
  })
  await dispatch(QUEUES.automation, "execute", { runId: run.id }, { delay: minutes * 60_000 })
  return { status: "waiting", message: `Waiting ${amount} ${unit}.` }
}

async function executeTagAction(data: Data, run: ExecRun, action: "add" | "remove"): Promise<NodeResult> {
  const tagName = data.tag != null ? String(data.tag).trim() : ""
  if (!tagName || !run.contactId) return { status: "skipped", message: "No tag or contact." }
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }

  const tag = await prisma.contactTag.upsert({
    where: { workspace_id_name: { workspace_id: contact.workspace_id, name: tagName } },
    create: { workspace_id: contact.workspace_id, name: tagName },
    update: {},
  })
  if (action === "add") {
    await prisma.contactTagPivot.upsert({
      where: { contact_id_tag_id: { contact_id: contact.id, tag_id: tag.id } },
      create: { contact_id: contact.id, tag_id: tag.id },
      update: {},
    })
  } else {
    await prisma.contactTagPivot.deleteMany({ where: { contact_id: contact.id, tag_id: tag.id } })
  }
  return { status: "ok", message: `${cap(action)} tag '${tagName}'.` }
}

async function executeUpdateContact(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const field = data.field != null ? String(data.field) : ""
  if (!field) return { status: "skipped", message: "No field specified." }
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }
  const value = renderTokens(String(data.value ?? ""), contact, context)

  const update: Prisma.ContactUpdateInput = {}
  switch (field) {
    case "name": {
      const [first = "", ...rest] = value.trim().split(/\s+/)
      update.first_name = first
      update.last_name = rest.join(" ")
      break
    }
    case "first_name":
      update.first_name = value
      break
    case "last_name":
      update.last_name = value
      break
    case "phone":
    case "phone_e164":
      update.phone_e164 = value
      break
    case "email":
      update.email = value
      break
    case "language":
      update.language = value
      break
    case "country":
      update.country = value
      break
    default: {
      const key = field.startsWith("custom.") ? field.slice(7) : field
      const custom = (contact.custom_fields ?? {}) as unknown as Record<string, unknown>
      custom[key] = value
      update.custom_fields = custom as Prisma.InputJsonValue
      break
    }
  }
  await prisma.contact.update({ where: { id: contact.id }, data: update })
  return { status: "ok", message: `Updated contact.${field}.` }
}

async function executeWebhook(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const contact = await loadContact(run)
  let url = String(data.url ?? "")
  if (url === "") return { status: "error", message: "Webhook URL missing." }
  if (contact) url = renderTokens(url, contact, context)

  let method = String(data.method ?? "POST").toUpperCase()
  if (!["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method)) method = "POST"

  const headers = decodeJsonField(data.headers, contact, context) as Record<string, string>
  const payload = decodeJsonField(data.payload, contact, context)

  // A tenant types this URL, so it must not be allowed to reach the operator's
  // own network (localhost, RFC1918, cloud metadata).
  const blocked = await describeBlockedUrl(url)
  if (blocked) return { status: "error", message: `Webhook URL rejected: ${blocked}` }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10_000)
  try {
    let target = url
    const init: RequestInit = { method, headers: { ...headers }, signal: controller.signal }
    if (method === "GET") {
      const qs = new URLSearchParams()
      for (const [k, v] of Object.entries(payload)) qs.set(k, String(v))
      const sep = url.includes("?") ? "&" : "?"
      if (qs.toString()) target = `${url}${sep}${qs.toString()}`
    } else {
      init.headers = { "Content-Type": "application/json", ...headers }
      init.body = JSON.stringify({ ...payload, context })
    }
    const res = await fetch(target, init)
    return {
      status: "ok",
      message: `Webhook ${method} ${url} → ${res.status}`,
      output: { status: res.status },
      context_update: { webhook_status: res.status },
    }
  } finally {
    clearTimeout(timer)
  }
}

async function executeCondition(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const contact = await loadContact(run)
  const passed = await evaluateCondition(data, contact, context)
  return conditionResult(passed, data)
}

async function executeSendWhatsapp(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }

  if (data.template_ref) {
    return sendWhatsappPayload(run, "template", null, {
      template: { name: String(data.template_ref), language: String(data.language ?? "en"), components: [] },
    })
  }
  const body = renderTokens(String(data.body ?? ""), contact, context)
  return dispatchMessage(run, pickChannel(data), "text", body, null)
}

async function executeSendSms(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }
  const body = renderTokens(String(data.body ?? ""), contact, context)
  return dispatchMessage(run, "sms", "text", body, null)
}

async function executeSendEmail(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const contact = await loadContact(run)
  if (!contact || !contact.email) return { status: "skipped", message: "Contact has no email address." }
  const subject = renderTokens(String(data.subject ?? "Message from us"), contact, context)
  const body = renderTokens(String(data.body ?? ""), contact, context)
  // Laravel queues AutomationEmail (markdown mail layout, nl2br(e($body))): the
  // rendered body is escaped, newlines survive, and the send happens on the mail
  // queue so a slow SMTP server never stalls the run.
  const html = renderAutomationEmail(body, { appName: env.appName, appUrl: env.appUrl })
  await dispatch(QUEUES.mail, "send", { opts: { to: contact.email, subject, html, text: body } })
  return { status: "ok", message: `Email queued to ${contact.email}.` }
}

async function executeAiReply(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }
  const workspaceId = run.workspaceId
  const userMessage = String(context.message_body ?? "")
  const history = (Array.isArray(context.history) ? context.history : []) as LlmMessage[]

  let reply: string | null = null
  let tokens = 0

  if (data.chatbot_id) {
    const bot = await prisma.aiChatbot.findFirst({
      where: { id: Number(data.chatbot_id), workspace_id: workspaceId },
    })
    if (!bot || !bot.enabled) return { status: "error", message: "Chatbot not found or disabled." }
    const prompt = userMessage !== "" ? userMessage : renderTokens(String(data.prompt ?? ""), contact, context)
    const result = await runChatbotForApi(bot, prompt, workspaceId, history)
    reply = result.reply
    tokens = result.tokens_used
  } else {
    const system = renderTokens(String(data.prompt ?? "You are a helpful assistant."), contact, context)
    const messages: LlmMessage[] = [
      { role: "system", content: system },
      {
        role: "user",
        content: userMessage !== "" ? userMessage : "Write a helpful, friendly message to the contact.",
      },
    ]
    try {
      const response = await llmChat(workspaceId, messages, { max_tokens: 512 })
      reply = response.text
      tokens = response.promptTokens + response.completionTokens
    } catch (e) {
      return { status: "error", message: `AI generation failed: ${(e as Error).message}` }
    }
  }

  if (!reply) return { status: "skipped", message: "AI returned no reply." }
  const send = await sendTextViaChannel(run, String(data.channel ?? "whatsapp"), reply, "bot")
  return {
    status: send.status ?? "ok",
    message: (send.status ?? "ok") === "ok" ? "AI reply sent." : send.message,
    output: { reply, tokens_used: tokens },
    context_update: { last_ai_reply: reply },
  }
}

async function executeRunChatbot(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }
  if (!data.chatbot_id) return { status: "error", message: "No chatbot selected." }
  const bot = await prisma.aiChatbot.findFirst({
    where: { id: Number(data.chatbot_id), workspace_id: run.workspaceId },
  })
  if (!bot || !bot.enabled) return { status: "error", message: "Chatbot not found or disabled." }

  let message = String(context.message_body ?? "")
  if (message === "" && data.prompt) message = renderTokens(String(data.prompt), contact, context)
  if (message === "") message = "Hello"

  const history = (Array.isArray(context.history) ? context.history : []) as LlmMessage[]
  const result = await runChatbotForApi(bot, message, run.workspaceId, history)
  const reply = result.reply
  if (!reply) return { status: "skipped", message: "Chatbot returned no reply." }

  const send = await sendTextViaChannel(run, String(data.channel ?? "whatsapp"), reply, "bot")
  return {
    status: send.status ?? "ok",
    message: (send.status ?? "ok") === "ok" ? "Chatbot reply sent." : send.message,
    output: { reply, tokens_used: result.tokens_used },
    context_update: { last_ai_reply: reply },
  }
}

async function executeAddToCampaign(data: Data, run: ExecRun): Promise<NodeResult> {
  const campaignId = data.campaign_id != null ? Number(data.campaign_id) : null
  if (!campaignId || !run.contactId) return { status: "skipped", message: "No campaign_id or contact." }

  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } })
  if (!campaign) return { status: "error", message: `Campaign ${campaignId} not found.` }
  if (campaign.workspace_id !== run.workspaceId) {
    return { status: "error", message: "Campaign belongs to a different workspace." }
  }

  const exists = await prisma.campaignRecipient.count({
    where: { campaign_id: campaignId, contact_id: run.contactId },
  })
  if (exists > 0) return { status: "skipped", message: "Contact already in campaign." }

  await prisma.campaignRecipient.create({
    data: { campaign_id: campaignId, contact_id: run.contactId, status: "queued" },
  })
  return { status: "ok", message: `Contact added to campaign ${campaignId}.` }
}

async function executeSendTemplate(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const name = data.template_name ?? data.template_ref
  if (!name) return { status: "error", message: "No template selected." }
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }

  const components: Record<string, unknown>[] = []
  const vars = Array.isArray(data.variables)
    ? (data.variables as unknown[]).map((v) => String(v))
    : toList(data.variables)
  if (vars.length > 0) {
    const params = vars.map((v) => ({ type: "text", text: renderTokens(v, contact, context) }))
    components.push({ type: "body", parameters: params })
  }

  return sendWhatsappPayload(run, "template", null, {
    template: { name: String(name), language: String(data.language ?? "en"), components },
  })
}

async function executeSendMedia(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }
  const type = MEDIA_TYPES.includes(String(data.media_type)) ? String(data.media_type) : "image"
  const channel = pickChannel(data)
  if ((channel === "messenger" || channel === "instagram") && type !== "image") {
    return { status: "skipped", message: `${cap(channel)} supports image media only.` }
  }
  const link = renderTokens(String(data.link ?? ""), contact, context)
  if (link === "") return { status: "error", message: "Media link is required." }
  const caption = data.caption != null ? renderTokens(String(data.caption), contact, context) : null
  const payload: Record<string, unknown> = { link }
  if (caption) payload.caption = caption
  if (data.filename) payload.filename = String(data.filename)
  return dispatchMessage(run, channel, type, caption, payload)
}

async function executeSendSequence(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }
  const steps = parseSteps(data.steps)
  if (steps.length === 0) return { status: "skipped", message: "No steps configured." }

  let sent = 0
  for (const step of steps) {
    let res: NodeResult
    if (step.kind === "media") {
      const payload: Record<string, unknown> = { link: renderTokens(step.link ?? "", contact, context) }
      if (step.caption) payload.caption = renderTokens(step.caption, contact, context)
      res = await sendWhatsappPayload(run, step.media_type ?? "image", (payload.caption as string) ?? null, payload)
    } else {
      res = await sendWhatsappPayload(run, "text", renderTokens(step.body ?? "", contact, context), null)
    }
    if (res.status === "error") return { status: "error", message: `Sequence step failed: ${res.message}` }
    if (res.status === "ok") sent++
  }
  return { status: "ok", message: `Sent ${sent} sequence step(s).` }
}

async function executeQuickReplies(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }
  const body = renderTokens(String(data.body ?? ""), contact, context)
  const buttons = toList(data.buttons)
  if (body === "" || buttons.length === 0) {
    return { status: "error", message: "Body and at least one button are required." }
  }
  return sendWhatsappPayload(run, "interactive", body, { interactive: buttonInteractive(body, buttons) })
}

async function executeListMessage(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }
  const body = renderTokens(String(data.body ?? ""), contact, context)
  const rows = parseRows(data.rows)
  if (body === "" || rows.length === 0) {
    return { status: "error", message: "Body and at least one list item are required." }
  }
  const interactive = listInteractive(
    body,
    String(data.button_label ?? "Menu"),
    String(data.section_title ?? "Options"),
    rows
  )
  return sendWhatsappPayload(run, "interactive", body, { interactive })
}

async function executeAskQuestion(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }
  const question = renderTokens(String(data.question ?? ""), contact, context)
  if (question === "") return { status: "error", message: "Question text is required." }

  const send = await sendTextViaChannel(run, String(data.channel ?? "whatsapp"), question, "automation")
  // Could not deliver the question (e.g. no open Messenger/Instagram thread) — do not park.
  if (send.status !== "ok") return send

  const varName = (data.variable != null && String(data.variable) !== "" ? String(data.variable) : "answer")
  const nextNodeId = nextTargetFrom(run)
  await prisma.automationRun.update({
    where: { id: run.id },
    data: { status: "waiting", resume_node_id: nextNodeId },
  })
  return {
    status: "waiting",
    message: `Asked question — waiting for reply → {{context.${varName}}}`,
    context_update: { _awaiting_reply: true, _reply_var: varName },
  }
}

async function executeRunSubflow(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const ref = data.automation_uuid ?? data.automation_id
  if (!ref) return { status: "error", message: "No sub-flow selected." }
  if (!run.contactId) return { status: "skipped", message: "Sub-flows require a contact." }

  const numeric = Number(ref)
  const target = await prisma.automation.findFirst({
    where: {
      workspace_id: run.workspaceId,
      OR: [{ uuid: String(ref) }, ...(Number.isInteger(numeric) ? [{ id: numeric }] : [])],
    },
  })
  if (!target) return { status: "error", message: "Sub-flow not found." }
  if (target.id === run.automationId) return { status: "skipped", message: "A flow cannot call itself." }
  if (target.status !== "active") return { status: "skipped", message: "Sub-flow is not active." }

  // Guarded like any other trigger: a contact already inside the sub-flow is not
  // started again (AutomationEngine::executeRunSubflow → triggerForContact).
  await triggerForContact(target, run.contactId, context)
  return { status: "ok", message: `Triggered sub-flow '${target.name}'.` }
}

async function executeAssignAgent(data: Data, run: ExecRun): Promise<NodeResult> {
  if (!run.contactId) return { status: "skipped", message: "No contact to assign." }
  const conversation = await prisma.conversation.findFirst({
    where: { workspace_id: run.workspaceId, contact_id: run.contactId },
    orderBy: { last_message_at: "desc" },
  })
  if (!conversation) return { status: "skipped", message: "No conversation found for contact." }

  let userId: number | null = null
  let userName: string | null = null
  if (data.user_id) {
    // Same membership rule as the builder's agent dropdown (workspace_users),
    // plus Laravel's primary-workspace rule (User::where('workspace_id', …)), so an
    // agent that can be picked can always be assigned.
    const user = await prisma.user.findFirst({
      where: {
        id: Number(data.user_id),
        OR: [
          { workspace_id: run.workspaceId },
          { workspaceMemberships: { some: { workspace_id: run.workspaceId } } },
        ],
      },
      select: { id: true, name: true },
    })
    if (!user) return { status: "error", message: "Assigned user not found in workspace." }
    userId = user.id
    userName = user.name
  }
  await prisma.conversation.update({
    where: { id: conversation.id },
    data: { assigned_user_id: userId, assigned_to: "human", handover_at: new Date() },
  })
  // Conversation::updated hook → assigned / transferred / unassigned + handover
  // rows, actor null (system) like Laravel's auth()->user() inside a queued job.
  await logConversationChanges(
    conversation,
    { assigned_user_id: userId, assigned_to: "human" },
    null,
    automationActivityMeta(run)
  )
  try {
    await broadcast(CHANNELS.workspace(run.workspaceId), EVENTS.conversationUpdated, {
      conversation_uuid: conversation.uuid,
    })
  } catch {
    /* best effort */
  }
  // ConversationAssigned → SendConversationAssignedNotification (assignee only).
  if (userId) {
    const contact = await loadContact(run)
    await notifyUsers(
      [userId],
      "conversation_assigned",
      {
        type: "conversation_assigned",
        title: "Conversation assigned to you",
        message: `Someone assigned a conversation with ${contact ? fullName(contact) || "Unknown" : "Unknown"}`,
        conversation_id: conversation.id,
        conversation_uuid: conversation.uuid,
        assigned_by: null,
        contact_name: contact ? fullName(contact) || "Unknown" : "Unknown",
        // route('client.inbox.show', $conversation)
        url: `/app/inbox/${conversation.uuid}`,
      },
      { push: true }
    )
  }
  return { status: "ok", message: userName ? `Assigned to ${userName}.` : "Handed off to a human agent." }
}

async function executeCtaButton(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }
  const body = renderTokens(String(data.body ?? ""), contact, context)
  const url = renderTokens(String(data.url ?? ""), contact, context)
  if (body === "" || url === "") return { status: "error", message: "Body and URL are required." }

  const interactive = {
    type: "cta_url",
    body: { text: body.slice(0, 1024) },
    action: {
      name: "cta_url",
      parameters: { display_text: String(data.display_text ?? "Open").slice(0, 20), url },
    },
  }
  return sendWhatsappPayload(run, "interactive", body, { interactive })
}

async function executeSendLocation(data: Data, run: ExecRun): Promise<NodeResult> {
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }
  const lat = data.latitude
  const lng = data.longitude
  if (lat == null || lng == null || lat === "" || lng === "") {
    return { status: "error", message: "Latitude and longitude are required." }
  }
  const payload = {
    location: {
      latitude: Number(lat),
      longitude: Number(lng),
      name: data.name ?? null,
      address: data.address ?? null,
    },
  }
  return sendWhatsappPayload(run, "location", (data.name as string) ?? null, payload)
}

async function executeSendPoll(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }
  const question = renderTokens(String(data.question ?? ""), contact, context)
  const options = toList(data.options)
  if (question === "" || options.length === 0) {
    return { status: "error", message: "Question and options are required." }
  }
  const interactive =
    options.length <= 3
      ? buttonInteractive(question, options)
      : listInteractive(
          question,
          String(data.button_label ?? "Vote"),
          "Options",
          options.map((o) => ({ title: o, description: "" }))
        )
  return sendWhatsappPayload(run, "interactive", question, { interactive })
}

async function executeWhatsappForm(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }
  const flowId = String(data.flow_id ?? "")
  if (flowId === "") return { status: "error", message: "Flow ID is required." }
  const body = renderTokens(String(data.body ?? ""), contact, context)
  const cta = String(data.flow_cta ?? "Open form")

  const params: Record<string, unknown> = {
    flow_message_version: "3",
    flow_id: flowId,
    flow_cta: cta.slice(0, 20),
    flow_action: "navigate",
    flow_token: String(data.flow_token ? data.flow_token : `flow_${run.id}`),
  }
  if (data.screen) params.flow_action_payload = { screen: String(data.screen) }

  const interactive = {
    type: "flow",
    body: { text: (body !== "" ? body : cta).slice(0, 1024) },
    action: { name: "flow", parameters: params },
  }
  return sendWhatsappPayload(run, "interactive", body, { interactive })
}

async function executeWhatsappCatalog(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }
  const body = renderTokens(String(data.body ?? "Browse our catalog"), contact, context)
  const action: Record<string, unknown> = { name: "catalog_message" }
  if (data.thumbnail_product_retailer_id) {
    action.parameters = { thumbnail_product_retailer_id: String(data.thumbnail_product_retailer_id) }
  }
  const interactive = { type: "catalog_message", body: { text: body.slice(0, 1024) }, action }
  return sendWhatsappPayload(run, "interactive", body, { interactive })
}

async function executeSendProduct(
  data: Data,
  run: ExecRun,
  context: Ctx,
  platform: "woocommerce" | "shopify"
): Promise<NodeResult> {
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }

  const where: Prisma.EcommerceProductWhereInput = { workspace_id: run.workspaceId, platform }
  if (data.store_id) where.store_id = Number(data.store_id)
  if (data.product_id) {
    const numeric = Number(data.product_id)
    where.OR = [
      ...(Number.isInteger(numeric) ? [{ id: numeric }] : []),
      { external_id: String(data.product_id) },
    ]
  } else if (data.external_id) {
    where.external_id = String(data.external_id)
  } else {
    return { status: "error", message: "No product selected." }
  }

  const product = await prisma.ecommerceProduct.findFirst({ where })
  if (!product) return { status: "error", message: "Product not found. Sync your store products first." }

  const raw = (product.raw as Record<string, unknown> | null) ?? {}
  const url = (raw.permalink as string) ?? (raw.onlineStoreUrl as string) ?? null
  const priceNum = product.price != null ? Number(product.price) : null
  const lines = [
    `*${product.name}*`,
    priceNum !== null ? `Price: ${priceNum.toFixed(2)}` : null,
    product.sku ? `SKU: ${product.sku}` : null,
    url,
  ].filter(Boolean) as string[]
  let caption = lines.join("\n")
  if (data.body) caption = `${renderTokens(String(data.body), contact, context)}\n\n${caption}`

  if (product.image_url) {
    return sendWhatsappPayload(run, "image", caption, { link: product.image_url, caption })
  }
  return sendWhatsappPayload(run, "text", caption, null)
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** PHP `format('M j, Y g:i A')` (withYear) / `format('M j, g:i A')` — wall-clock, like Carbon. */
export function formatDateTime(d: Date, withYear: boolean): string {
  const h24 = d.getHours()
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  const time = `${h12}:${String(d.getMinutes()).padStart(2, "0")} ${h24 < 12 ? "AM" : "PM"}`
  const date = `${MONTHS[d.getMonth()]} ${d.getDate()}`
  return withYear ? `${date}, ${d.getFullYear()} ${time}` : `${date}, ${time}`
}

/** Carbon::toDateTimeString() — `Y-m-d H:i:s`. */
export function toDateTimeString(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

async function executeBookAppointment(
  data: Data,
  run: ExecRun,
  context: Ctx,
  withMeet: boolean
): Promise<NodeResult> {
  const contact = await loadContact(run)
  if (!contact) return { status: "skipped", message: "Contact not found." }
  const google = await GoogleClient.resolve()
  if (!google) return { status: "error", message: "Google Workspace integration is not configured." }

  const startRaw = renderTokens(String(data.start ?? ""), contact, context).trim()
  const start = startRaw ? new Date(startRaw) : null
  if (!start || Number.isNaN(start.getTime())) {
    return { status: "error", message: "A valid start date/time is required." }
  }
  const duration = Math.max(1, Number(data.duration_minutes ?? 30) || 30)
  const end = new Date(start.getTime() + duration * 60_000)
  const summary = renderTokens(String(data.summary ?? (withMeet ? "Meeting" : "Appointment")), contact, context)
  const description = data.description != null ? renderTokens(String(data.description), contact, context) : null

  let res: { event_id: string | null; html_link: string | null; meet_url: string | null }
  try {
    res = await google.createCalendarEvent({
      calendarId: String(data.calendar_id || "primary"),
      summary,
      startIso: start.toISOString(),
      endIso: end.toISOString(),
      attendeeEmails: contact.email ? [contact.email] : [],
      withMeet,
      description: withMeet ? null : description,
      timezone: data.timezone ? String(data.timezone) : null,
    })
  } catch (e) {
    return { status: "error", message: (e as Error).message }
  }

  if (withMeet) {
    const meet = res.meet_url
    if (!meet) {
      return { status: "error", message: "Meet link was not created. Ensure the calendar can create conferences." }
    }
    const ctx = { meet_url: meet, appointment_event_id: res.event_id }
    if (data.send_link !== false) {
      const msg = `📹 Join your meeting "${summary}" (${formatDateTime(start, false)}):\n${meet}`
      await sendTextViaChannel(run, String(data.channel ?? "whatsapp"), msg, "automation")
    }
    return { status: "ok", message: "Google Meet created.", output: ctx, context_update: ctx }
  }

  const ctx = { appointment_link: res.html_link, appointment_event_id: res.event_id }
  if (data.send_confirmation) {
    let msg = `✅ Your appointment "${summary}" is booked for ${formatDateTime(start, true)}.`
    if (res.html_link) msg += `\n${res.html_link}`
    await sendTextViaChannel(run, String(data.channel ?? "whatsapp"), msg, "automation")
  }
  return {
    status: "ok",
    message: `Appointment booked for ${toDateTimeString(start)}.`,
    output: ctx,
    context_update: ctx,
  }
}

async function executeGoogleSheets(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const google = await GoogleClient.resolve()
  if (!google) return { status: "error", message: "Google Workspace integration is not configured." }
  const spreadsheetId = String(data.spreadsheet_id ?? "")
  const range = String(data.range ?? "")
  if (spreadsheetId === "" || range === "") {
    return { status: "error", message: "Spreadsheet ID and range are required." }
  }
  const contact = await loadContact(run)
  try {
    if (String(data.mode ?? "append") === "read") {
      const rows = await google.readSheetRange(spreadsheetId, range)
      const varName = String(data.result_var || "sheet")
      return {
        status: "ok",
        message: `Read ${rows.length} row(s) from sheet.`,
        output: { rows },
        context_update: {
          [varName]: String((rows[0] as unknown[] | undefined)?.[0] ?? ""),
          [`${varName}_json`]: JSON.stringify(rows),
        },
      }
    }
    const values = toLines(data.values).map((v) => (contact ? renderTokens(v.trim(), contact, context) : v.trim()))
    const res = await google.appendSheetRow(spreadsheetId, range, values)
    return { status: "ok", message: "Appended row to sheet.", output: res }
  } catch (e) {
    return { status: "error", message: (e as Error).message }
  }
}

async function executeGoogleDocs(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const google = await GoogleClient.resolve()
  if (!google) return { status: "error", message: "Google Workspace integration is not configured." }
  const templateId = String(data.template_doc_id ?? "")
  if (templateId === "") return { status: "error", message: "Template document ID is required." }
  const contact = await loadContact(run)
  const title = contact ? renderTokens(String(data.title ?? "Document"), contact, context) : String(data.title ?? "Document")
  const replacements = parseReplacements(data.replacements, contact, context)
  let res: { doc_id: string; url: string }
  try {
    res = await google.createDocFromTemplate(templateId, title || "Document", replacements)
  } catch (e) {
    return { status: "error", message: (e as Error).message }
  }
  const ctx = { doc_url: res.url, doc_id: res.doc_id }
  if (data.send_link) {
    await sendTextViaChannel(run, String(data.channel ?? "whatsapp"), `📄 ${title}:\n${res.url}`, "automation" as never)
  }
  return { status: "ok", message: "Document generated.", output: ctx, context_update: ctx }
}

async function executeGoogleForms(data: Data, run: ExecRun, context: Ctx): Promise<NodeResult> {
  const google = await GoogleClient.resolve()
  if (!google) return { status: "error", message: "Google Workspace integration is not configured." }
  const formId = String(data.form_id ?? "")
  if (formId === "") return { status: "error", message: "Form ID is required." }
  const contact = await loadContact(run)
  const mode = String(data.mode ?? "send_link") === "read_response" ? "read_response" : "send_link"

  try {
    if (mode === "read_response") {
      const responses = await google.listFormResponses(formId)
      if (responses.length === 0) return { status: "skipped", message: "No form responses yet." }
      const latest = responses[0] as Record<string, unknown>
      const varName = String(data.result_var || "form")
      const answers: Record<string, string> = {}
      const answerMap = (latest.answers as Record<string, Record<string, unknown>> | undefined) ?? {}
      for (const [questionId, answer] of Object.entries(answerMap)) {
        const textAnswers = ((answer.textAnswers as Record<string, unknown> | undefined)?.answers as
          | { value?: string }[]
          | undefined) ?? []
        answers[questionId] = textAnswers.map((a) => a.value ?? "").join(", ")
      }
      return {
        status: "ok",
        message: "Read latest form response.",
        output: { response_id: latest.responseId ?? null, answers },
        context_update: {
          [`${varName}_id`]: String(latest.responseId ?? ""),
          [`${varName}_json`]: JSON.stringify(answers),
        },
      }
    }

    const form = (await google.getForm(formId)) as Record<string, unknown>
    const url = String(form.responderUri ?? "")
    if (url === "") return { status: "error", message: "Form has no shareable responder link." }
    const title = ((form.info as Record<string, unknown> | undefined)?.title as string) ?? "Form"
    const ctx = { form_url: url, form_title: title }
    if (data.send_link && contact) {
      const body = data.body ? renderTokens(String(data.body), contact, context) : `📋 ${title}`
      await sendTextViaChannel(run, String(data.channel ?? "whatsapp"), `${body}\n${url}`, "automation" as never)
    }
    return { status: "ok", message: "Fetched form link.", output: ctx, context_update: ctx }
  } catch (e) {
    return { status: "error", message: (e as Error).message }
  }
}

// ─── Executor dispatch ──────────────────────────────────────────────────────

/**
 * Execute one node. `type` and `data` are already normalised by the walker
 * (data comes from node.config or node.data). Never throws — a thrown error is
 * caught and returned as an error result so the run can fail gracefully.
 */
export async function executeNode(
  type: string,
  data: Data,
  run: ExecRun,
  context: Ctx
): Promise<NodeResult> {
  try {
    switch (type) {
      case "wait":
        return await executeWait(data, run)
      case "add_tag":
        return await executeTagAction(data, run, "add")
      case "remove_tag":
        return await executeTagAction(data, run, "remove")
      case "update_contact":
        return await executeUpdateContact(data, run, context)
      case "webhook":
        return await executeWebhook(data, run, context)
      case "condition":
        return await executeCondition(data, run, context)
      case "send_whatsapp":
      // Legacy alias written by the pre-canvas builder.
      case "send_message":
        return await executeSendWhatsapp(data, run, context)
      case "send_sms":
        return await executeSendSms(data, run, context)
      case "send_email":
        return await executeSendEmail(data, run, context)
      case "ai_reply":
        return await executeAiReply(data, run, context)
      case "add_to_campaign":
        return await executeAddToCampaign(data, run)
      case "send_template":
        return await executeSendTemplate(data, run, context)
      case "send_media":
        return await executeSendMedia(data, run, context)
      case "send_sequence":
        return await executeSendSequence(data, run, context)
      case "quick_replies":
        return await executeQuickReplies(data, run, context)
      case "list_message":
        return await executeListMessage(data, run, context)
      case "ask_question":
        return await executeAskQuestion(data, run, context)
      case "run_subflow":
        return await executeRunSubflow(data, run, context)
      case "assign_agent":
        return await executeAssignAgent(data, run)
      case "cta_button":
        return await executeCtaButton(data, run, context)
      case "send_location":
        return await executeSendLocation(data, run)
      case "send_poll":
        return await executeSendPoll(data, run, context)
      case "run_chatbot":
        return await executeRunChatbot(data, run, context)
      case "book_appointment":
        return await executeBookAppointment(data, run, context, false)
      case "google_meet":
        return await executeBookAppointment(data, run, context, true)
      case "whatsapp_form":
        return await executeWhatsappForm(data, run, context)
      case "whatsapp_catalog":
        return await executeWhatsappCatalog(data, run, context)
      case "woocommerce_product":
        return await executeSendProduct(data, run, context, "woocommerce")
      case "shopify_product":
        return await executeSendProduct(data, run, context, "shopify")
      case "google_sheets":
        return await executeGoogleSheets(data, run, context)
      case "google_docs":
        return await executeGoogleDocs(data, run, context)
      case "google_forms":
        return await executeGoogleForms(data, run, context)
      // Terminal marker node — the walker stops the run when it sees this.
      case "end":
        return { status: "ok", message: "Flow ended." }
      default:
        return { status: "skipped", message: `Unknown node type: ${type}` }
    }
  } catch (e) {
    console.error(`[automation] node error [${type}]:`, (e as Error).message)
    return { status: "error", message: (e as Error).message }
  }
}

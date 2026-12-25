import type { AutomationStatus, Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { upsertContact } from "@/modules/shared/services/contact-service"
import { isNewEvent, releaseEvent } from "@/modules/ecommerce/services/webhook-dedupe"
import { sha256 } from "@/lib/crypto"
import { notFound } from "@/lib/api"
import { triggerWebhookAutomation } from "./engine"
import { readWebhookConfig, type WebhookConfig } from "../webhook-config"
import {
  eventAllowed,
  readDeliveryId,
  readEvent,
  resolvePlatform,
  verifySignature,
} from "../webhook-platforms"
import {
  buildWebhookContext,
  extractIdentity,
  payloadTokenPaths,
  storablePayload,
} from "../webhook-payload"
import { parseWebhookBody, paramsToObject } from "../webhook-input"

/**
 * Inbound intake for an automation's public webhook URL.
 *
 * One endpoint serves Shopify, WooCommerce and anything else that can POST
 * JSON: the platform preset stored on the automation decides how the request
 * is authenticated and how the payload is read (see ../webhook-platforms.ts).
 *
 * Order of business, and why:
 *   1. resolve the automation by its URL token (the primary credential)
 *   2. verify the HMAC signature, when a secret is configured
 *   3. drop events the user filtered out, before doing any work
 *   4. drop redeliveries of an event already handled (platforms retry a lot)
 *   5. match — or optionally create — the contact from the payload
 *   6. start the run, then record the delivery either way
 *
 * Every outcome is written to automation_webhook_deliveries, including the
 * rejections: "the platform says it is sending and nothing happens" is the
 * single most common support ticket for this kind of feature, and the log is
 * what answers it.
 */

export type DeliveryStatus =
  | "accepted"
  | "ignored"
  | "duplicate"
  | "unauthorized"
  | "invalid"
  | "failed"

export interface IntakeResult {
  status: DeliveryStatus
  httpStatus: number
  body: Record<string, unknown>
}

interface AutomationRow {
  id: number
  workspace_id: number
  status: AutomationStatus
  trigger_type: string | null
  trigger_config: Prisma.JsonValue
}

const MAX_BODY_BYTES = 1_000_000

/** Headers worth keeping on the delivery row — never the whole request. */
const LOGGED_HEADERS = [
  "content-type",
  "user-agent",
  "x-shopify-topic",
  "x-shopify-webhook-id",
  "x-shopify-shop-domain",
  "x-shopify-hmac-sha256",
  "x-wc-webhook-topic",
  "x-wc-webhook-source",
  "x-wc-webhook-delivery-id",
  "x-wc-webhook-signature",
  "x-delivery-id",
  "x-request-id",
  "x-event-type",
]

function pickHeaders(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {}
  for (const name of LOGGED_HEADERS) {
    const value = headers.get(name)
    // A signature is a MAC, not a secret, but there is no reason to store the
    // whole thing — enough to eyeball that the platform sent one.
    if (value) out[name] = name.includes("hmac") || name.includes("signature") ? `${value.slice(0, 12)}…` : value.slice(0, 200)
  }
  return out
}

function clientIp(req: Request): string | null {
  const forwarded = req.headers.get("x-forwarded-for")
  const ip = forwarded ? forwarded.split(",")[0]!.trim() : req.headers.get("x-real-ip")?.trim()
  return ip && ip.length <= 45 ? ip : null
}

export interface ParsedRequest {
  payload: Record<string, unknown>
  rawBody: string
}

/**
 * `$request->all()` with the raw body preserved: the signature is computed over
 * the exact bytes, so the body is read once as text and parsed from that.
 * Multipart is the one shape no platform signs, so it takes the form-data path.
 */
export async function parseRequest(req: Request): Promise<ParsedRequest> {
  let query: Record<string, unknown> = {}
  try {
    query = paramsToObject(new URL(req.url).searchParams)
  } catch {
    /* malformed URL → no query input */
  }

  const contentType = req.headers.get("content-type") ?? ""
  let body: Record<string, unknown> = {}
  let rawBody = ""

  try {
    if (contentType.toLowerCase().includes("multipart/form-data")) {
      const form = await req.formData()
      body = paramsToObject(form as unknown as Iterable<[string, unknown]>)
    } else {
      rawBody = await req.text()
      if (rawBody.length > MAX_BODY_BYTES) rawBody = rawBody.slice(0, MAX_BODY_BYTES)
      body = parseWebhookBody(contentType, rawBody)
    }
  } catch {
    /* unreadable body → empty payload */
  }

  return { payload: { ...query, ...body }, rawBody }
}

async function logDelivery(
  automation: AutomationRow,
  config: WebhookConfig,
  fields: {
    status: DeliveryStatus
    event: string | null
    payload: Record<string, unknown>
    headers: Record<string, string>
    ip: string | null
    error?: string | null
    contactId?: number | null
    runId?: number | null
  }
): Promise<void> {
  try {
    await prisma.automationWebhookDelivery.create({
      data: {
        automation_id: automation.id,
        workspace_id: automation.workspace_id,
        platform: config.platform,
        event: fields.event,
        status: fields.status,
        error: fields.error ?? null,
        payload: storablePayload(fields.payload) as Prisma.InputJsonValue,
        headers: fields.headers as Prisma.InputJsonValue,
        contact_id: fields.contactId ?? null,
        run_id: fields.runId ?? null,
        source_ip: fields.ip,
      },
    })
  } catch (e) {
    // The log is a diagnostic, never a reason to reject a delivery.
    console.error("[automation-webhook] delivery log failed:", (e as Error).message)
  }
}

/**
 * Find the contact this payload is about, creating one when the automation is
 * configured to. Returns null when the payload carries no usable identity — the
 * run still starts, contactless, exactly as it did before presets existed.
 */
export async function resolveContact(
  automation: AutomationRow,
  payload: Record<string, unknown>,
  config: WebhookConfig
): Promise<number | null> {
  const platform = resolvePlatform(config.platform)
  const identity = extractIdentity(payload, platform, config.mapping)
  if (!identity.email && !identity.phone) return null

  if (identity.email) {
    const byEmail = await prisma.contact.findFirst({
      where: { workspace_id: automation.workspace_id, email: identity.email, deleted_at: null },
      select: { id: true },
    })
    if (byEmail) return byEmail.id
  }
  if (identity.phone) {
    const byPhone = await prisma.contact.findFirst({
      where: { workspace_id: automation.workspace_id, phone_e164: identity.phone, deleted_at: null },
      select: { id: true },
    })
    if (byPhone) return byPhone.id
  }

  if (!config.create_contact) return null

  const created = await upsertContact(automation.workspace_id, {
    email: identity.email,
    phone_e164: identity.phone,
    first_name: identity.first_name,
    last_name: identity.last_name,
    source: `webhook:${config.platform}`,
  })
  return created?.id ?? null
}

/**
 * Handle one inbound delivery. `parsed` is passed in so the caller can read the
 * body once and keep the raw bytes for signature verification.
 */
export async function handleWebhookDelivery(
  automation: AutomationRow,
  req: Request,
  parsed: ParsedRequest
): Promise<IntakeResult> {
  const config = readWebhookConfig(automation.trigger_config)
  const platform = resolvePlatform(config.platform)
  const headers = pickHeaders(req.headers)
  const ip = clientIp(req)
  const { payload, rawBody } = parsed

  const event = readEvent(platform, req.headers, payload, config.event_header, config.event_path)

  const signature = verifySignature(rawBody, req.headers, {
    platform,
    secret: config.secret,
    header: config.signature_header,
    encoding: config.signature_encoding,
    required: config.require_signature,
  })
  if (!signature.ok) {
    await logDelivery(automation, config, {
      status: "unauthorized",
      event,
      payload,
      headers,
      ip,
      error:
        signature.reason === "missing_signature"
          ? "Signature required but the request carried none."
          : "Signature did not match the configured signing secret.",
    })
    return {
      status: "unauthorized",
      httpStatus: 401,
      body: { error: "Invalid signature." },
    }
  }

  if (!eventAllowed(event, config.events)) {
    await logDelivery(automation, config, {
      status: "ignored",
      event,
      payload,
      headers,
      ip,
      error: `Event "${event ?? "(none)"}" is not in this trigger's event filter.`,
    })
    return { status: "ignored", httpStatus: 202, body: { status: "ignored" } }
  }

  // Idempotency. Platforms retry aggressively on a slow response, and Shopify
  // in particular redelivers the same order for days; without this the customer
  // gets the same message again each time.
  const deliveryId = readDeliveryId(platform, req.headers)
  const dedupeKey = deliveryId
    ? `${event ?? "-"}:${deliveryId}`.slice(0, 128)
    : rawBody !== ""
      ? `${event ?? "-"}:${sha256(rawBody)}`.slice(0, 128)
      : null
  const dedupeProvider = `auto_wh_${automation.id}`.slice(0, 32)

  if (dedupeKey) {
    if (!(await isNewEvent(dedupeProvider, dedupeKey))) {
      await logDelivery(automation, config, {
        status: "duplicate",
        event,
        payload,
        headers,
        ip,
        error: "Already processed — this is a redelivery of an event the automation has run.",
      })
      return { status: "duplicate", httpStatus: 202, body: { status: "duplicate" } }
    }
  }

  let contactId: number | null = null
  try {
    contactId = await resolveContact(automation, payload, config)
  } catch (e) {
    // A contact problem must not lose the delivery: run the flow contactless
    // and let the log say what happened.
    console.error("[automation-webhook] contact resolution failed:", (e as Error).message)
  }

  const context = buildWebhookContext(payload, { event, platform: config.platform })

  try {
    const runId = await triggerWebhookAutomation(automation, contactId, context)
    await logDelivery(automation, config, {
      status: "accepted",
      event,
      payload,
      headers,
      ip,
      contactId,
      runId,
      // A webhook trigger that was switched to another type keeps its token;
      // the request is still accepted (parity with Laravel) but nothing runs.
      error: runId ? null : "Accepted, but no run started — the automation's trigger is not the webhook trigger.",
    })
    return { status: "accepted", httpStatus: 202, body: { status: "accepted", run_id: runId } }
  } catch (e) {
    const message = (e as Error).message
    console.error("[webhook:automation] failed to enqueue run:", message)
    // The event was already marked seen: release it so the platform's retry is
    // processed instead of being deduped away.
    if (dedupeKey) await releaseEvent(dedupeProvider, dedupeKey)
    await logDelivery(automation, config, {
      status: "failed",
      event,
      payload,
      headers,
      ip,
      contactId,
      error: message,
    })
    return { status: "failed", httpStatus: 500, body: { error: "Failed to accept webhook." } }
  }
}

/** The automation behind a public webhook token, or null. */
export async function findAutomationByToken(token: string): Promise<AutomationRow | null> {
  if (!token || token.length > 64) return null
  return prisma.automation.findFirst({
    where: { trigger_token: token, status: "active" },
    select: {
      id: true,
      workspace_id: true,
      status: true,
      trigger_type: true,
      trigger_config: true,
    },
  })
}

/**
 * Re-run a captured delivery ("Replay" in the builder). Skips signature checks
 * and idempotency — the payload has already been authenticated once, and the
 * whole point is to run it again.
 */
export async function replayDelivery(
  workspaceId: number,
  automationUuid: string,
  deliveryId: number
): Promise<{ run_id: number | null }> {
  const automation = await prisma.automation.findFirst({
    where: { uuid: automationUuid, workspace_id: workspaceId },
    select: {
      id: true,
      workspace_id: true,
      status: true,
      trigger_type: true,
      trigger_config: true,
    },
  })
  if (!automation) throw notFound("Automation not found.")

  const delivery = await prisma.automationWebhookDelivery.findFirst({
    where: { id: deliveryId, automation_id: automation.id },
  })
  if (!delivery) throw notFound("Delivery not found.")

  const config = readWebhookConfig(automation.trigger_config)
  const payload = (delivery.payload ?? {}) as Record<string, unknown>
  const contactId = await resolveContact(automation, payload, config).catch(() => null)
  const context = buildWebhookContext(payload, { event: delivery.event, platform: config.platform })

  const runId = await triggerWebhookAutomation(automation, contactId, context)

  await logDelivery(automation, config, {
    status: runId ? "accepted" : "invalid",
    event: delivery.event,
    payload,
    headers: { "x-replay-of": String(delivery.id) },
    ip: null,
    contactId,
    runId,
    error: runId ? null : "Replay did not start a run — the automation must be active with a webhook trigger.",
  })

  return { run_id: runId }
}

export interface DeliverySummary {
  id: number
  status: string
  platform: string
  event: string | null
  error: string | null
  contact_id: number | null
  run_id: number | null
  source_ip: string | null
  created_at: Date
  payload: Record<string, unknown>
  headers: Record<string, unknown>
  /** Dotted paths in this payload, ready to paste as {{context.<path>}}. */
  tokens: string[]
}

/**
 * Recent deliveries for the builder's inspector. Capped and workspace-scoped;
 * the payload comes back whole because reading it is the entire point (it is
 * how a user discovers that Shopify puts the email at `customer.email`).
 */
export async function listWebhookDeliveries(
  workspaceId: number,
  automationUuid: string,
  limit = 20
): Promise<DeliverySummary[]> {
  const automation = await prisma.automation.findFirst({
    where: { uuid: automationUuid, workspace_id: workspaceId },
    select: { id: true },
  })
  if (!automation) throw notFound("Automation not found.")

  const rows = await prisma.automationWebhookDelivery.findMany({
    where: { automation_id: automation.id },
    orderBy: { id: "desc" },
    take: Math.min(Math.max(limit, 1), 50),
  })

  return rows.map((r) => {
    const payload = (r.payload ?? {}) as Record<string, unknown>
    return {
      id: r.id,
      status: r.status,
      platform: r.platform,
      event: r.event,
      error: r.error,
      contact_id: r.contact_id,
      run_id: r.run_id,
      source_ip: r.source_ip,
      created_at: r.created_at,
      payload,
      headers: (r.headers ?? {}) as Record<string, unknown>,
      tokens: payloadTokenPaths(payload),
    }
  })
}

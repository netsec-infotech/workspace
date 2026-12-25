/**
 * Reading arbitrary webhook bodies.
 *
 * A Shopify order, a WooCommerce order and whatever an internal tool posts have
 * nothing in common but being JSON, so everything here is path-driven and
 * defensive: unknown shapes yield empty values, never throws.
 *
 * Two jobs:
 *   1. pull the contact's identity out of the body (dotted paths, first hit wins)
 *   2. flatten the body into `{{context.payload.*}}` tokens the flow can use
 */

import { cleanPhone } from "@/modules/ecommerce/services/normalizer"
import { effectivePaths, type IdentityPaths, type WebhookPlatform } from "./webhook-platforms"

/** Depth/size caps — a webhook body is untrusted input, not a document store. */
export const MAX_FLATTEN_DEPTH = 6
export const MAX_FLATTEN_KEYS = 250
/** Bodies above this are logged truncated; the run still sees the parsed object. */
export const MAX_STORED_PAYLOAD_BYTES = 64_000

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"])

/**
 * Read a dotted path out of a payload. Supports array indexes both as
 * `items.0.sku` and `items[0].sku`.
 */
export function getPath(source: unknown, path: string): unknown {
  const parts = String(path ?? "")
    .replace(/\[(\d+)\]/g, ".$1")
    .split(".")
    .map((p) => p.trim())
    .filter((p) => p !== "")
  if (parts.length === 0) return undefined

  let node: unknown = source
  for (const part of parts) {
    if (node == null) return undefined
    if (UNSAFE_KEYS.has(part)) return undefined
    if (Array.isArray(node)) {
      const index = Number(part)
      if (!Number.isInteger(index) || index < 0 || index >= node.length) return undefined
      node = node[index]
      continue
    }
    if (typeof node !== "object") return undefined
    node = (node as Record<string, unknown>)[part]
  }
  return node
}

/** A path's value as a trimmed string — objects and arrays count as "no value". */
export function getStringPath(source: unknown, path: string): string {
  const value = getPath(source, path)
  if (value == null || typeof value === "object") return ""
  if (typeof value === "boolean") return value ? "true" : "false"
  return String(value).trim()
}

/** First path with a non-empty scalar value. */
export function firstValue(source: unknown, paths: readonly string[]): string {
  for (const path of paths) {
    const value = getStringPath(source, path)
    if (value !== "") return value
  }
  return ""
}

/**
 * Flatten nested objects into dotted keys so a flow can write
 * `{{context.payload.customer.email}}`. Arrays keep numeric segments
 * (`line_items.0.title`) and also expose a `.count`, which is what a message
 * usually wants ("your 3 items are on the way").
 */
export function flatten(
  value: unknown,
  prefix = "",
  out: Record<string, string> = {},
  depth = 0
): Record<string, string> {
  if (Object.keys(out).length >= MAX_FLATTEN_KEYS) return out

  if (value == null) {
    if (prefix) out[prefix] = ""
    return out
  }
  if (Array.isArray(value)) {
    if (prefix) out[`${prefix}.count`] = String(value.length)
    if (depth >= MAX_FLATTEN_DEPTH) return out
    value.slice(0, 20).forEach((item, i) => flatten(item, prefix ? `${prefix}.${i}` : String(i), out, depth + 1))
    return out
  }
  if (typeof value === "object") {
    if (depth >= MAX_FLATTEN_DEPTH) return out
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (UNSAFE_KEYS.has(key)) continue
      flatten(child, prefix ? `${prefix}.${key}` : key, out, depth + 1)
      if (Object.keys(out).length >= MAX_FLATTEN_KEYS) break
    }
    return out
  }
  if (prefix) out[prefix] = typeof value === "boolean" ? (value ? "true" : "false") : String(value)
  return out
}

/** Token names the builder offers after a real delivery, e.g. `payload.customer.email`. */
export function payloadTokenPaths(payload: Record<string, unknown>, limit = 60): string[] {
  return Object.keys(flatten(payload, "payload"))
    .filter((k) => !k.endsWith(".count"))
    .slice(0, limit)
}

export interface WebhookIdentity {
  email: string | null
  phone: string | null
  first_name: string | null
  last_name: string | null
}

export interface IdentityMapping {
  email?: string | null
  phone?: string | null
  first_name?: string | null
  last_name?: string | null
}

/**
 * Pull the contact's identity out of a payload using the platform preset,
 * overridden per-field by whatever the user mapped in the builder.
 */
export function extractIdentity(
  payload: Record<string, unknown>,
  platform: WebhookPlatform,
  mapping?: IdentityMapping
): WebhookIdentity {
  const paths: IdentityPaths = effectivePaths(platform, mapping)
  const email = firstValue(payload, paths.email).toLowerCase()
  const phone = cleanPhone(firstValue(payload, paths.phone))
  const first = firstValue(payload, paths.first_name)
  const last = firstValue(payload, paths.last_name)

  return {
    // Cheap sanity check only: the contact table is the wrong place to enforce
    // deliverability, but "N/A" or a whole JSON blob must not land in it.
    email: email !== "" && email.includes("@") && email.length <= 190 ? email : null,
    phone: phone && phone.replace(/\D/g, "").length >= 6 ? phone : null,
    first_name: first !== "" ? first.slice(0, 128) : null,
    last_name: last !== "" ? last.slice(0, 128) : null,
  }
}

/**
 * The run context for a webhook-triggered automation:
 *   payload           → the raw object (conditions can read it via getPath)
 *   payload.<path>    → flattened scalars for {{context.payload.…}} tokens
 *   webhook_event     → the platform topic, when there was one
 *
 * Flattened keys are top-level context entries, which is what makes the dotted
 * token lookup in renderTokens work for both shapes.
 */
export function buildWebhookContext(
  payload: Record<string, unknown>,
  extra: { event?: string | null; platform?: string | null } = {}
): Record<string, unknown> {
  const context: Record<string, unknown> = { payload }
  for (const [key, value] of Object.entries(flatten(payload, "payload"))) {
    context[key] = value
  }
  if (extra.event) context.webhook_event = extra.event
  if (extra.platform) context.webhook_platform = extra.platform
  return context
}

/** Payload as stored on the delivery row — capped so one huge body can't bloat the table. */
export function storablePayload(payload: Record<string, unknown>): Record<string, unknown> {
  let json = ""
  try {
    json = JSON.stringify(payload)
  } catch {
    return { _error: "payload is not serialisable" }
  }
  if (json.length <= MAX_STORED_PAYLOAD_BYTES) return payload
  return {
    _truncated: true,
    _bytes: json.length,
    _preview: json.slice(0, MAX_STORED_PAYLOAD_BYTES),
  }
}

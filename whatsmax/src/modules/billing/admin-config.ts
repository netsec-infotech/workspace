import "server-only"
import type { PaymentGatewayConfig } from "@prisma/client"
import { decryptJson } from "@/lib/crypto"
import { MASK, isMasked, type GatewayDef } from "@/components/admin/config/gateways"
import { webhookUrl } from "./config"
import {
  canonicalizeCredentialSet,
  hasSecret,
  splitCredentialSets,
  type CredentialMode,
  type CredentialSet,
  type CredentialSets,
} from "./credentials"
import type { GatewayKey } from "./types"

/**
 * Admin-side view of a PaymentGatewayConfig row — the read/merge logic behind
 * /api/admin/payment-gateways. Ports PaymentGatewayConfigController (index /
 * show / update): separate `test` and `live` credential sets, secrets masked on
 * read, masked/blank values ignored on write.
 */

/** Decrypt a row into canonical-keyed `{test, live}` sets (legacy flat rows included). */
export function readCredentialSets(
  gateway: GatewayKey,
  row: Pick<PaymentGatewayConfig, "credentials" | "test_mode"> | null | undefined
): CredentialSets {
  if (!row) return { test: {}, live: {} }
  const raw = decryptJson<Record<string, unknown>>(row.credentials) ?? {}
  const sets = splitCredentialSets(raw, row.test_mode)
  return {
    test: canonicalizeCredentialSet(gateway, sets.test),
    live: canonicalizeCredentialSet(gateway, sets.live),
  }
}

function maskSet(def: GatewayDef, set: CredentialSet): CredentialSet {
  const out: CredentialSet = {}
  for (const f of def.fields) {
    const v = set[f.key] ?? ""
    out[f.key] = f.secret ? (v !== "" ? MASK : "") : v
  }
  return out
}

/** Merge submitted values onto a stored set: blank and •••• keep the stored value. */
export function mergeCredentialSet(
  def: GatewayDef,
  existing: CredentialSet,
  incoming: Record<string, string> | undefined
): CredentialSet {
  const merged: CredentialSet = { ...existing }
  if (!incoming) return merged
  const allowed = new Set(def.fields.map((f) => f.key))
  const canonical = canonicalizeCredentialSet(def.gateway as GatewayKey, incoming)
  for (const [k, v] of Object.entries(canonical)) {
    if (!allowed.has(k)) continue
    if (v === null || v === undefined || v === "" || isMasked(v)) continue
    merged[k] = String(v).trim()
  }
  return merged
}

export interface GatewayAdminRow {
  gateway: string
  name: string
  enabled: boolean
  test_mode: boolean
  /** PaymentGatewayConfig::hasActiveCredentials — a secret exists for the ACTIVE mode. */
  configured: boolean
  /** Back-compat alias of `configured`. */
  has_credentials: boolean
  configured_test: boolean
  configured_live: boolean
  fields: { key: string; label: string; secret: boolean; hint: string | null }[]
  note: string | null
  webhook_url: string
}

export function describeGateway(
  def: GatewayDef,
  row: PaymentGatewayConfig | null | undefined
): GatewayAdminRow {
  const key = def.gateway as GatewayKey
  const sets = readCredentialSets(key, row)
  const testMode = row?.test_mode ?? true
  const mode: CredentialMode = testMode ? "test" : "live"
  const configured = hasSecret(key, sets[mode])
  return {
    gateway: def.gateway,
    name: def.name,
    enabled: row?.enabled ?? false,
    test_mode: testMode,
    configured,
    has_credentials: configured,
    configured_test: hasSecret(key, sets.test),
    configured_live: hasSecret(key, sets.live),
    fields: def.fields.map((f) => ({
      key: f.key,
      label: f.label,
      secret: !!f.secret,
      hint: f.hint ?? null,
    })),
    note: def.note ?? null,
    webhook_url: webhookUrl(key),
  }
}

/** `show` payload: the row description plus both credential sets, secrets masked. */
export function describeGatewayWithCredentials(
  def: GatewayDef,
  row: PaymentGatewayConfig | null | undefined
): GatewayAdminRow & { credentials: CredentialSets } {
  const sets = readCredentialSets(def.gateway as GatewayKey, row)
  return {
    ...describeGateway(def, row),
    credentials: { test: maskSet(def, sets.test), live: maskSet(def, sets.live) },
  }
}

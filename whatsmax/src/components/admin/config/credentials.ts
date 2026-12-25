import "server-only"
import { prisma } from "@/lib/db"
import { decryptJson } from "@/lib/crypto"
import { MASK, isMasked } from "./gateways"
import { SECRET_KEY_HINTS } from "./integrations-catalog"

/**
 * Server-side credential helpers shared by the admin config API.
 * Credentials are stored as encrypted JSON maps; secrets are NEVER returned to
 * the client — only masked placeholders / booleans.
 */

export type CredentialMap = Record<string, string>

/** Decrypt a stored credentials column to a flat string map. */
export function readCredentials(payload: string | null | undefined): CredentialMap {
  const raw = decryptJson<Record<string, unknown>>(payload) ?? {}
  const out: CredentialMap = {}
  for (const [k, v] of Object.entries(raw)) {
    if (v === null || v === undefined) continue
    out[k] = String(v)
  }
  return out
}

/** True when at least one credential value is non-empty. */
export function hasCredentials(payload: string | null | undefined): boolean {
  const c = readCredentials(payload)
  return Object.values(c).some((v) => v !== "")
}

/**
 * Merge incoming credential values onto the existing map.
 * - empty values are ignored (preserve existing)
 * - masked placeholders (••••) are ignored (preserve existing secret)
 * Returns the merged map and the list of keys actually changed.
 */
export function mergeCredentials(
  existing: CredentialMap,
  incoming: Record<string, unknown>
): { merged: CredentialMap; changedKeys: string[] } {
  const merged: CredentialMap = { ...existing }
  const changedKeys: string[] = []
  for (const [k, v] of Object.entries(incoming)) {
    if (v === null || v === undefined || v === "") continue
    if (isMasked(v)) continue
    const str = String(v)
    if (merged[k] !== str) changedKeys.push(k)
    merged[k] = str
  }
  return { merged, changedKeys }
}

/** Mask secret values for safe display: secrets become •••• if set, "" if empty. */
export function maskForDisplay(
  creds: CredentialMap,
  secretKeys: Set<string>
): CredentialMap {
  const out: CredentialMap = {}
  for (const [k, v] of Object.entries(creds)) {
    out[k] = secretKeys.has(k) ? (v ? MASK : "") : v
  }
  return out
}

/** Generic mask: any value that looks secret by key name is masked. */
export function maskAll(creds: CredentialMap): CredentialMap {
  const out: CredentialMap = {}
  for (const [k, v] of Object.entries(creds)) {
    out[k] = v && SECRET_KEY_HINTS.has(k) ? MASK : v ? "set" : ""
  }
  return out
}

/** Extract the request IP (proxy-aware), capped to the column length. */
export function clientIp(req: Request): string | null {
  const fwd = req.headers.get("x-forwarded-for")
  if (fwd) return fwd.split(",")[0]!.trim().slice(0, 45)
  return req.headers.get("x-real-ip")?.slice(0, 45) ?? null
}

export type AuditAction =
  | "create"
  | "update"
  | "delete"
  | "enable"
  | "disable"
  | "test"
  | "rotate"

/** Write an IntegrationAuditLog row (best-effort — never throws into the request). */
export async function writeAuditLog(opts: {
  req: Request
  adminUserId?: number | null
  integrationConfigId?: number | null
  provider?: string | null
  action: AuditAction
  changedKeys?: string[]
}): Promise<void> {
  try {
    await prisma.integrationAuditLog.create({
      data: {
        admin_user_id: opts.adminUserId ?? null,
        integration_config_id: opts.integrationConfigId ?? null,
        provider: opts.provider ?? null,
        action: opts.action,
        diff_json: opts.changedKeys && opts.changedKeys.length ? opts.changedKeys : undefined,
        ip: clientIp(opts.req),
        user_agent: opts.req.headers.get("user-agent")?.slice(0, 512) ?? null,
      },
    })
  } catch (err) {
    console.warn("[admin] audit log write failed:", (err as Error).message)
  }
}

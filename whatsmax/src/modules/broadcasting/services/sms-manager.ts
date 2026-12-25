/**
 * Resolves the SMS driver + credentials for a workspace — port of
 * app/Modules/Broadcasting/Services/Sms/SmsDriverManager::forWorkspace().
 *
 * Order (identical to Laravel):
 *  1. the workspace's SmsProviderConfig flagged `default`;
 *  2. otherwise walk the providers in priority order and take the first that
 *     has either a workspace config (CredentialResolver::workspaceSmsConfig) or
 *     an admin platform default (`sms_<provider>_default` IntegrationConfig).
 *
 * Credentials are stored encrypted and decrypted here. Throws when nothing is
 * configured at either level.
 */

import { prisma } from "@/lib/db"
import { decryptJson } from "@/lib/crypto"
import { resolveSmsDefault } from "@/modules/integrations/credential-resolver"
import { getSmsDriver, type SmsSendResult } from "./sms-driver"
import { SMS_PROVIDERS, hasCredentials } from "./sms-fields"

export interface BoundSmsDriver {
  provider: string
  senderId: string | null
  /** "workspace" = the tenant's own gateway, "platform" = admin default. */
  source: "workspace" | "platform"
  send(to: string, body: string): Promise<SmsSendResult>
}

export interface SmsConfigRow {
  provider: string
  is_default: boolean
  sender_id: string | null
  credentials: Record<string, string>
}

export interface SmsSelection {
  provider: string
  senderId: string | null
  credentials: Record<string, string>
  source: "workspace" | "platform"
}

/**
 * Pure selection logic (unit-tested): given the workspace rows and a lookup of
 * platform defaults, pick what SmsDriverManager::forWorkspace() would pick.
 */
export function selectSmsConfig(
  rows: SmsConfigRow[],
  platformDefaults: Record<string, Record<string, string> | null | undefined>
): SmsSelection | null {
  const flagged = rows.find((r) => r.is_default)
  if (flagged) {
    return {
      provider: flagged.provider,
      senderId: flagged.sender_id,
      credentials: flagged.credentials,
      source: "workspace",
    }
  }

  for (const provider of SMS_PROVIDERS) {
    const own = rows.find((r) => r.provider === provider)
    if (own && hasCredentials(own.credentials)) {
      return {
        provider,
        senderId: own.sender_id,
        credentials: own.credentials,
        source: "workspace",
      }
    }
    const platform = platformDefaults[provider]
    if (platform && hasCredentials(platform)) {
      return { provider, senderId: null, credentials: platform, source: "platform" }
    }
  }
  return null
}

export async function resolveWorkspaceSmsDriver(workspaceId: number): Promise<BoundSmsDriver> {
  const configs = await prisma.smsProviderConfig.findMany({
    where: { workspace_id: workspaceId },
    orderBy: { id: "asc" },
  })
  const rows: SmsConfigRow[] = configs.map((c) => ({
    provider: c.provider,
    is_default: c.is_default,
    sender_id: c.sender_id,
    credentials: decryptJson<Record<string, string>>(c.credentials) ?? {},
  }))

  // Platform defaults are only consulted when no workspace row is flagged default.
  const platformDefaults: Record<string, Record<string, string> | null> = {}
  if (!rows.some((r) => r.is_default)) {
    for (const provider of SMS_PROVIDERS) {
      const own = rows.find((r) => r.provider === provider)
      if (own && hasCredentials(own.credentials)) break // selection stops here anyway
      platformDefaults[provider] = await resolveSmsDefault(provider)
      if (platformDefaults[provider]) break
    }
  }

  const selected = selectSmsConfig(rows, platformDefaults)
  if (!selected) {
    throw new Error(`No SMS provider configured for workspace ${workspaceId}.`)
  }

  const driver = getSmsDriver(selected.provider)
  const { credentials, senderId } = selected

  return {
    provider: selected.provider,
    senderId,
    source: selected.source,
    async send(to, body) {
      return driver.send(to, body, credentials, senderId ?? undefined)
    },
  }
}

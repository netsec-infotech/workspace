/**
 * Workspace SMS gateway configuration — port of SmsProviderController
 * (index / update / destroy). Credentials are stored encrypted and only ever
 * leave the server masked.
 */

import { prisma } from "@/lib/db"
import { decryptJson, encryptJson } from "@/lib/crypto"
import { HttpError } from "@/lib/api"
import {
  SMS_PROVIDERS,
  SMS_PROVIDER_FIELDS,
  SMS_PROVIDER_LABELS,
  hasCredentials,
  isSmsProvider,
  maskCredentials,
  mergeCredentials,
  type SmsProviderField,
  type SmsProviderName,
} from "./sms-fields"

export interface SmsProviderView {
  provider: SmsProviderName
  label: string
  fields: SmsProviderField[]
  configured: boolean
  default: boolean
  sender_id: string
  masked: Record<string, string>
}

/** SmsProviderController::index — one entry per supported provider. */
export async function listSmsProviders(workspaceId: number): Promise<SmsProviderView[]> {
  const configs = await prisma.smsProviderConfig.findMany({ where: { workspace_id: workspaceId } })
  const byProvider = new Map(configs.map((c) => [c.provider as string, c]))

  return SMS_PROVIDERS.map((provider) => {
    const config = byProvider.get(provider)
    const creds = config ? (decryptJson<Record<string, string>>(config.credentials) ?? {}) : {}
    return {
      provider,
      label: SMS_PROVIDER_LABELS[provider],
      fields: SMS_PROVIDER_FIELDS[provider],
      configured: !!config && hasCredentials(creds),
      default: config?.is_default ?? false,
      sender_id: config?.sender_id ?? "",
      masked: config ? maskCredentials(creds) : {},
    }
  })
}

export function assertSmsProvider(value: string): SmsProviderName {
  if (!isSmsProvider(value)) throw new HttpError(404, "Provider not found.")
  return value
}

/**
 * SmsProviderController::update — firstOrNew + merge: blank / masked incoming
 * credential values keep what is stored. Making one provider the default
 * clears the flag on the others.
 */
export async function saveSmsProvider(
  workspaceId: number,
  provider: SmsProviderName,
  input: {
    sender_id?: string | null
    default?: boolean
    credentials?: Record<string, string | null>
  }
) {
  const existing = await prisma.smsProviderConfig.findUnique({
    where: { workspace_id_provider: { workspace_id: workspaceId, provider } },
  })
  const stored = existing ? (decryptJson<Record<string, string>>(existing.credentials) ?? {}) : {}
  const merged = mergeCredentials(provider, stored, input.credentials ?? {})
  const makeDefault = input.default ?? false

  if (makeDefault) {
    await prisma.smsProviderConfig.updateMany({
      where: { workspace_id: workspaceId, provider: { not: provider } },
      data: { is_default: false },
    })
  }

  // `sender_id` absent/null keeps the stored one ($validated['sender_id'] ?? $config->sender_id).
  const senderId =
    input.sender_id === undefined || input.sender_id === null
      ? (existing?.sender_id ?? null)
      : input.sender_id

  const config = await prisma.smsProviderConfig.upsert({
    where: { workspace_id_provider: { workspace_id: workspaceId, provider } },
    create: {
      workspace_id: workspaceId,
      provider,
      sender_id: senderId,
      is_default: makeDefault,
      credentials: encryptJson(merged),
    },
    update: {
      sender_id: senderId,
      is_default: makeDefault,
      credentials: encryptJson(merged),
    },
    select: { id: true, provider: true, is_default: true, sender_id: true },
  })

  return {
    id: config.id,
    provider: config.provider,
    is_default: config.is_default,
    default: config.is_default,
    sender_id: config.sender_id ?? "",
    configured: hasCredentials(merged),
    masked: maskCredentials(merged),
    message: `${SMS_PROVIDER_LABELS[provider]} configuration saved.`,
  }
}

/** Remove by provider slug (Laravel) or by numeric row id (older callers). */
export async function removeSmsProvider(workspaceId: number, key: string): Promise<void> {
  const config = isSmsProvider(key)
    ? await prisma.smsProviderConfig.findUnique({
        where: { workspace_id_provider: { workspace_id: workspaceId, provider: key } },
      })
    : /^\d+$/.test(key)
      ? await prisma.smsProviderConfig.findFirst({
          where: { id: Number(key), workspace_id: workspaceId },
        })
      : null
  if (!config) {
    // A known provider with nothing stored is a no-op, like Laravel's where()->delete().
    if (isSmsProvider(key)) return
    throw new HttpError(404, "Provider not found.")
  }
  await prisma.smsProviderConfig.delete({ where: { id: config.id } })
}

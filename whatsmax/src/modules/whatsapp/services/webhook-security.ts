import crypto from "crypto"
import { prisma } from "@/lib/db"
import { decryptJson, sha256 } from "@/lib/crypto"
import { resolveMetaLoose } from "@/modules/integrations/credential-resolver"

/**
 * WhatsApp webhook security + credential helpers — port of
 * WhatsappWebhookController::verifyHmacSignature / globalVerifyToken and the
 * Meta credential resolution used across the embedded-signup + setup flows.
 */

export interface MetaSystemCredentials {
  appId: string | null
  appSecret: string | null
  systemUserToken: string | null
  /** Embedded-signup config id (Facebook Login for Business). */
  configIdWhatsapp: string | null
}

/**
 * Resolve the platform-level Meta App credentials from the `meta` IntegrationConfig
 * (mirrors Laravel's CredentialResolver::system()->meta()). Credentials are stored
 * as an encrypted JSON blob on the config row.
 */
export async function resolveSystemMetaCredentials(): Promise<MetaSystemCredentials | null> {
  // Central resolver: canonical `meta_app` slug, legacy `meta` rows honoured.
  const meta = await resolveMetaLoose()
  if (!meta) return null
  return {
    appId: meta.appId || null,
    appSecret: meta.appSecret || null,
    systemUserToken: meta.systemUserToken || null,
    configIdWhatsapp: meta.configIdWhatsapp || null,
  }
}

/**
 * App Access Token used for app-level Graph calls (subscriptions / subscribed_apps).
 * Must be passed as an `access_token` param, NOT a Bearer header.
 */
export function appAccessToken(appId: string, appSecret: string): string {
  return `${appId}|${appSecret}`
}

/**
 * Stable, system-wide verify token for the global webhook endpoint, so every
 * embedded-signup WABA can share one callback URL — sha256(appId + appSecret + salt).
 */
export function globalVerifyToken(appId: string, appSecret: string): string {
  return sha256(`${appId}${appSecret}wh_global_verify`)
}

/** Hash a per-WABA webhook verify token for O(1) lookup (matches Laravel). */
export function hashWebhookToken(token: string): string {
  return sha256(token)
}

/** Look up a WABA by the raw webhook token embedded in the callback URL. */
export async function findWabaByWebhookToken(token: string) {
  return prisma.whatsappBusinessAccount.findFirst({
    where: { webhook_verify_token_hash: hashWebhookToken(token) },
  })
}

/**
 * Verify Meta's X-Hub-Signature-256 header against the raw request body using a
 * timing-safe comparison. Returns true on a valid signature.
 *
 * @param rawBody      the exact bytes Meta signed (never a re-serialized object)
 * @param signature    the `X-Hub-Signature-256` header value (`sha256=...`)
 * @param appSecret    the Meta App secret
 */
export function verifyMetaHmac(
  rawBody: string,
  signature: string | null,
  appSecret: string
): boolean {
  if (!signature) return false
  const expected = "sha256=" + crypto.createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex")
  const a = Buffer.from(expected)
  const b = Buffer.from(signature)
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

/**
 * Resolve the app secret to validate an inbound webhook against: a WABA-level
 * override (`credentials.app_secret_override`) first, then the system Meta config.
 */
export async function resolveWebhookAppSecret(waba: {
  credentials: string | null
}): Promise<string | null> {
  const creds = decryptJson<Record<string, string>>(waba.credentials) ?? {}
  if (creds.app_secret_override) return creds.app_secret_override
  const meta = await resolveSystemMetaCredentials()
  return meta?.appSecret ?? null
}

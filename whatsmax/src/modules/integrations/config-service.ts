import type { IntegrationConfig } from "@prisma/client"
import { prisma } from "@/lib/db"
import { HttpError } from "@/lib/api"
import { readCredentials } from "@/components/admin/config/credentials"
import {
  canonicalSlug,
  isStorageSlug,
  providerDef,
  slugsFor,
} from "@/components/admin/config/integrations-catalog"

/**
 * Shared helpers for the admin Integrations routes + page — the controller half
 * of App\Modules\Integrations (IntegrationConfigController). Consumers of
 * credentials never come through here; they use ./credential-resolver.
 */

/** IntegrationConfig::isConfigured — local storage needs no credentials. */
export function isConfigured(row: Pick<IntegrationConfig, "provider" | "credentials">): boolean {
  if (canonicalSlug(row.provider) === "storage_local") return true
  return Object.values(readCredentials(row.credentials)).some((v) => v !== "")
}

/** Safe (secret-free) view of a row for the admin UI. */
export function serializeConfig(c: IntegrationConfig) {
  const creds = readCredentials(c.credentials)
  const def = providerDef(c.provider)
  // Non-secret catalogue values are echoed back so the form can show them;
  // secrets only ever report THAT they are set.
  const visible: Record<string, string> = {}
  for (const field of def?.fields ?? []) {
    if (!field.secret && creds[field.key]) visible[field.key] = creds[field.key]
  }
  return {
    id: c.id,
    provider: c.provider,
    canonical_provider: canonicalSlug(c.provider),
    label: c.label,
    mode: c.mode,
    enabled: c.enabled,
    is_default: c.is_default,
    has_credentials: Object.values(creds).some((v) => v !== ""),
    configured: isConfigured(c),
    set_keys: Object.keys(creds).filter((k) => creds[k] !== ""),
    visible_credentials: visible,
    has_webhook_secret: !!c.webhook_secret,
    last_test_status: c.last_test_status,
    last_test_message: c.last_test_message,
    last_tested_at: c.last_tested_at?.toISOString() ?? null,
    updated_at: c.updated_at.toISOString(),
  }
}

export type SerializedIntegration = ReturnType<typeof serializeConfig>

/**
 * The row Laravel's `firstOrNew(['provider', 'mode'])` would pick: the canonical
 * slug first, then any legacy alias of the same provider.
 */
export async function findByProviderMode(
  provider: string,
  mode: "test" | "live",
  excludeId?: number
): Promise<IntegrationConfig | null> {
  const slugs = slugsFor(provider)
  const rows = await prisma.integrationConfig.findMany({
    where: { provider: { in: slugs }, mode, ...(excludeId ? { id: { not: excludeId } } : {}) },
  })
  return slugs.map((slug) => rows.find((r) => r.provider === slug)).find(Boolean) ?? null
}

/** Every slug a storage row may carry (canonical + legacy) — for the exclusive default. */
export function allStorageSlugs(): string[] {
  return ["storage_local", "storage_s3", "storage_do", "storage_wasabi"].flatMap((p) => slugsFor(p))
}

export { canonicalSlug, isStorageSlug }

/** Prisma P2002 on unique(provider, mode) → 422 instead of a raw 500. */
export function rethrowUniqueAsValidation(err: unknown, mode: string): never {
  if ((err as { code?: string }).code === "P2002") {
    throw new HttpError(422, "Validation failed.", {
      errors: {
        mode: [`A ${mode} configuration already exists for this provider — edit that one instead.`],
      },
    })
  }
  throw err
}

import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created, HttpError } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { encryptJson } from "@/lib/crypto"
import { clearStorageCache } from "@/lib/storage-manager"
import {
  mergeCredentials,
  readCredentials,
  writeAuditLog,
} from "@/components/admin/config/credentials"
import {
  allStorageSlugs,
  canonicalSlug,
  findByProviderMode,
  isStorageSlug,
  rethrowUniqueAsValidation,
  serializeConfig,
} from "@/modules/integrations/config-service"

const createSchema = z.object({
  provider: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9_]+$/, "Use lowercase letters, numbers and underscores."),
  label: z.string().trim().min(1).max(128),
  mode: z.enum(["test", "live"]).default("live"),
  enabled: z.boolean().default(false),
  is_default: z.boolean().default(false),
  credentials: z.record(z.string(), z.string().max(1024)).optional(),
  webhook_secret: z.string().max(1024).optional(),
})

/** GET /api/admin/integrations — list all integration configs (no secrets). */
export const GET = handler(async () => {
  await requirePermission("manage_integrations")
  const configs = await prisma.integrationConfig.findMany({
    orderBy: [{ provider: "asc" }, { mode: "asc" }],
  })
  return ok({ integrations: configs.map(serializeConfig) })
})

/**
 * POST /api/admin/integrations — save a provider's configuration.
 *
 * Mirrors IntegrationConfigController@update's `firstOrNew(['provider','mode'])`:
 * when a row already exists for the provider + mode (under the canonical slug
 * or a legacy alias) it is UPDATED rather than colliding with
 * unique(provider, mode). The stored slug is always the canonical Laravel one.
 */
export const POST = handler(async (req) => {
  const admin = await requirePermission("manage_integrations")
  guardDemo()
  const body = await parseBody(req, createSchema)
  const provider = canonicalSlug(body.provider)
  const isStorage = isStorageSlug(provider)

  if (body.is_default && isStorage && !body.enabled) {
    throw new HttpError(422, "Only an enabled storage provider can be set as default.")
  }

  const existing = await findByProviderMode(provider, body.mode)
  const { merged, changedKeys } = mergeCredentials(
    readCredentials(existing?.credentials),
    body.credentials ?? {}
  )
  const isDefault = isStorage && !body.enabled ? false : body.is_default

  if (isDefault) {
    await prisma.integrationConfig.updateMany({
      where: isStorage
        ? { provider: { in: allStorageSlugs() }, is_default: true }
        : { provider: { in: [provider, body.provider] }, is_default: true },
      data: { is_default: false },
    })
  }

  const data = {
    provider,
    label: body.label,
    mode: body.mode,
    enabled: body.enabled,
    is_default: isDefault,
    credentials: Object.keys(merged).length > 0 ? encryptJson(merged) : null,
    ...(body.webhook_secret ? { webhook_secret: encryptJson(body.webhook_secret) } : {}),
    updated_by_admin_id: admin.id,
  }

  const config = await (existing
    ? prisma.integrationConfig.update({ where: { id: existing.id }, data })
    : prisma.integrationConfig.create({ data })
  ).catch((err) => rethrowUniqueAsValidation(err, body.mode))

  if (isStorage) clearStorageCache()

  await writeAuditLog({
    req,
    adminUserId: admin.id,
    integrationConfigId: config.id,
    provider: config.provider,
    action: existing ? "update" : "create",
    changedKeys,
  })
  if (body.enabled !== (existing?.enabled ?? false)) {
    await writeAuditLog({
      req,
      adminUserId: admin.id,
      integrationConfigId: config.id,
      provider: config.provider,
      action: config.enabled ? "enable" : "disable",
    })
  }

  return created(serializeConfig(config))
})

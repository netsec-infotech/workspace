import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail, noContent, notFound } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { encryptJson } from "@/lib/crypto"
import {
  readCredentials,
  mergeCredentials,
  writeAuditLog,
} from "@/components/admin/config/credentials"
import { clearStorageCache } from "@/lib/storage-manager"
import {
  allStorageSlugs,
  canonicalSlug,
  findByProviderMode,
  isStorageSlug,
  rethrowUniqueAsValidation,
  serializeConfig,
} from "@/modules/integrations/config-service"

type Ctx = { params: Promise<{ id: string }> }

const updateSchema = z.object({
  label: z.string().trim().min(1).max(128).optional(),
  mode: z.enum(["test", "live"]).optional(),
  enabled: z.boolean().optional(),
  is_default: z.boolean().optional(),
  credentials: z.record(z.string(), z.string().max(1024)).optional(),
  webhook_secret: z.string().max(1024).optional(),
})

async function load(id: string) {
  const numId = Number(id)
  if (!Number.isInteger(numId)) throw notFound()
  const config = await prisma.integrationConfig.findUnique({ where: { id: numId } })
  if (!config) throw notFound("Integration not found.")
  return config
}

/** PUT /api/admin/integrations/[id] — update config; logs enable/disable separately. */
export const PUT = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("manage_integrations")
  guardDemo()
  const { id } = await ctx.params
  const config = await load(id)
  const body = await parseBody(req, updateSchema)

  // Merge credentials, skipping masked/empty values to preserve stored secrets.
  let credentialsCol = config.credentials
  let changedKeys: string[] = []
  if (body.credentials) {
    const { merged, changedKeys: ck } = mergeCredentials(
      readCredentials(config.credentials),
      body.credentials
    )
    credentialsCol = encryptJson(merged)
    changedKeys = ck
  }

  const isStorage = isStorageSlug(config.provider)
  const willBeEnabled = body.enabled ?? config.enabled
  const mode = body.mode ?? config.mode

  // A row saved under a legacy slug (`meta`, `linkedin`, `openai`, `s3`, …) is
  // rewritten to its canonical Laravel slug on save — unless a canonical row
  // for the same mode already exists, in which case that one is authoritative
  // and this row is left as it is.
  const canonical = canonicalSlug(config.provider)
  const twin = await findByProviderMode(canonical, mode, config.id)
  if (twin && mode !== config.mode) {
    // Laravel's firstOrNew(['provider','mode']) would silently switch rows; an
    // id-addressed API cannot, so say which row to edit instead of a raw 500.
    return fail("Validation failed.", 422, {
      errors: {
        mode: [`A ${mode} configuration already exists for this provider — edit that one instead.`],
      },
    })
  }
  const provider = twin ? config.provider : canonical

  // Default-storage guard: only an enabled storage provider can be the default
  // (mirrors IntegrationConfigController::setDefault()).
  if (body.is_default && isStorage && !willBeEnabled) {
    return fail("Only an enabled storage provider can be set as default.", 422)
  }

  if (body.is_default) {
    await prisma.integrationConfig.updateMany({
      where: isStorage
        ? // The default storage backend is exclusive across ALL storage providers.
          { provider: { in: allStorageSlugs() }, is_default: true, id: { not: config.id } }
        : { provider: config.provider, is_default: true, id: { not: config.id } },
      data: { is_default: false },
    })
  }

  // Disabling a storage provider that was the default clears its default flag
  // (mirrors IntegrationConfigController::toggle()).
  let isDefault = body.is_default ?? config.is_default
  if (isStorage && body.enabled === false) isDefault = false

  const wasEnabled = config.enabled
  const updated = await prisma.integrationConfig
    .update({
      where: { id: config.id },
      data: {
        provider,
        label: body.label ?? config.label,
        mode,
        enabled: body.enabled ?? config.enabled,
        is_default: isDefault,
        credentials: credentialsCol,
        webhook_secret: body.webhook_secret
          ? encryptJson(body.webhook_secret)
          : config.webhook_secret,
        updated_by_admin_id: admin.id,
      },
    })
    .catch((err) => rethrowUniqueAsValidation(err, mode))

  // Any storage change may alter the resolved backend — drop the 60 s cache.
  if (isStorage) clearStorageCache()

  await writeAuditLog({
    req,
    adminUserId: admin.id,
    integrationConfigId: updated.id,
    provider: updated.provider,
    action: "update",
    changedKeys,
  })
  if (typeof body.enabled === "boolean" && body.enabled !== wasEnabled) {
    await writeAuditLog({
      req,
      adminUserId: admin.id,
      integrationConfigId: updated.id,
      provider: updated.provider,
      action: updated.enabled ? "enable" : "disable",
    })
  }

  return ok(serializeConfig(updated))
})

/** DELETE /api/admin/integrations/[id]. */
export const DELETE = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("manage_integrations")
  guardDemo()
  const { id } = await ctx.params
  const config = await load(id)

  await prisma.integrationConfig.delete({ where: { id: config.id } })
  if (isStorageSlug(config.provider)) clearStorageCache()

  await writeAuditLog({
    req,
    adminUserId: admin.id,
    integrationConfigId: config.id,
    provider: config.provider,
    action: "delete",
  })

  return noContent()
})

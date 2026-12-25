import { randomBytes } from "crypto"
import { prisma } from "@/lib/db"
import { handler, ok, notFound } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { encryptJson } from "@/lib/crypto"
import { writeAuditLog } from "@/components/admin/config/credentials"

type Ctx = { params: Promise<{ id: string }> }

/**
 * POST /api/admin/integrations/[id]/rotate — generate a fresh 32-byte webhook
 * secret, store it encrypted and audit the rotation.
 * Ports IntegrationConfigController::rotate().
 */
export const POST = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("manage_integrations")
  guardDemo()
  const { id } = await ctx.params
  const numId = Number(id)
  if (!Number.isInteger(numId)) throw notFound()

  const config = await prisma.integrationConfig.findUnique({ where: { id: numId } })
  if (!config) throw notFound("Integration not found.")

  const secret = randomBytes(32).toString("hex")

  await prisma.integrationConfig.update({
    where: { id: config.id },
    data: {
      webhook_secret: encryptJson(secret),
      updated_by_admin_id: admin.id,
    },
  })

  await writeAuditLog({
    req,
    adminUserId: admin.id,
    integrationConfigId: config.id,
    provider: config.provider,
    action: "rotate",
    changedKeys: ["webhook_secret"],
  })

  return ok({ rotated: true, has_webhook_secret: true })
})

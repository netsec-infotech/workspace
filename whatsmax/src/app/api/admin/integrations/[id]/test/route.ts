import { prisma } from "@/lib/db"
import { handler, ok, notFound } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { readCredentials, writeAuditLog } from "@/components/admin/config/credentials"
import { testConnection } from "@/modules/integrations/connection-tester"

type Ctx = { params: Promise<{ id: string }> }

/** POST /api/admin/integrations/[id]/test — run the probe, persist + audit the result. */
export const POST = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("manage_integrations")
  guardDemo()
  const { id } = await ctx.params
  const numId = Number(id)
  if (!Number.isInteger(numId)) throw notFound()
  const config = await prisma.integrationConfig.findUnique({ where: { id: numId } })
  if (!config) throw notFound("Integration not found.")

  const creds = readCredentials(config.credentials)
  const result = await testConnection(config.provider, creds)

  await prisma.integrationConfig.update({
    where: { id: config.id },
    data: {
      last_tested_at: new Date(),
      last_test_status: result.ok ? "ok" : "fail",
      last_test_message: result.message.slice(0, 512),
    },
  })

  await writeAuditLog({
    req,
    adminUserId: admin.id,
    integrationConfigId: config.id,
    provider: config.provider,
    action: "test",
  })

  return ok({ ...result, last_tested_at: new Date().toISOString() })
})

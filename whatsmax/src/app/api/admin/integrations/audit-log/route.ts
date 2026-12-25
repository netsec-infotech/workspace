import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, ok, parseQuery } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"

/**
 * GET /api/admin/integrations/audit-log — paginated integration audit trail,
 * newest first, with the acting admin's name joined in.
 * Ports IntegrationConfigController::auditLogIndex().
 */

const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(50),
})

export const GET = handler(async (req) => {
  await requirePermission("manage_integrations")
  const { page, perPage } = parseQuery(req, listSchema)

  const [total, logs] = await Promise.all([
    prisma.integrationAuditLog.count(),
    prisma.integrationAuditLog.findMany({
      orderBy: { created_at: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
  ])

  const adminIds = [
    ...new Set(logs.map((l) => l.admin_user_id).filter((v): v is number => v != null)),
  ]
  const admins = adminIds.length
    ? await prisma.adminUser.findMany({
        where: { id: { in: adminIds } },
        select: { id: true, name: true },
      })
    : []
  const adminName = new Map(admins.map((a) => [a.id, a.name]))

  return ok({
    data: logs.map((log) => ({
      id: log.id,
      provider: log.provider,
      action: log.action,
      changed_keys: Array.isArray(log.diff_json) ? (log.diff_json as string[]) : [],
      admin_user_id: log.admin_user_id,
      admin_name: log.admin_user_id ? (adminName.get(log.admin_user_id) ?? null) : null,
      ip: log.ip,
      user_agent: log.user_agent,
      created_at: log.created_at.toISOString(),
    })),
    total,
    page,
    perPage,
    lastPage: Math.max(1, Math.ceil(total / perPage)),
  })
})

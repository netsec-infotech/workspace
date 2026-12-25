import { z } from "zod"
import { handler, parseQuery, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import type { Prisma } from "@prisma/client"

const querySchema = z.object({
  action: z.string().optional(),
  actor_admin_id: z.coerce.number().int().optional(),
  user_id: z.coerce.number().int().optional(),
  page: z.coerce.number().int().min(1).optional(),
  perPage: z.coerce.number().int().min(1).max(100).optional(),
})

export type AuditLogQuery = z.infer<typeof querySchema>

export interface AuditLogRow {
  id: number
  action: string
  auditable_type: string | null
  auditable_id: number | null
  ip: string | null
  url: string | null
  created_at: string
  user: { id: number; name: string; email: string } | null
  actor_admin: { id: number; name: string; email: string } | null
}

export interface AuditLogResult {
  data: AuditLogRow[]
  total: number
  page: number
  perPage: number
  lastPage: number
}

/** Read-only, paginated global audit log with filters. */
export async function listAuditLogs(q: AuditLogQuery): Promise<AuditLogResult> {
  const page = q.page ?? 1
  const perPage = q.perPage ?? 30

  const where: Prisma.AuditLogWhereInput = {}
  if (q.action) where.action = q.action
  if (q.actor_admin_id) where.actor_admin_id = q.actor_admin_id
  if (q.user_id) where.user_id = q.user_id

  const [total, rows] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { created_at: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
      include: { user: { select: { id: true, name: true, email: true } } },
    }),
  ])

  // actor_admin_id has no Prisma relation on AuditLog — resolve admin names in one query.
  const adminIds = Array.from(
    new Set(rows.map((r) => r.actor_admin_id).filter((id): id is number => id != null))
  )
  const admins = adminIds.length
    ? await prisma.adminUser.findMany({
        where: { id: { in: adminIds } },
        select: { id: true, name: true, email: true },
      })
    : []
  const adminMap = new Map(admins.map((a) => [a.id, a]))

  return {
    data: rows.map((r) => ({
      id: r.id,
      action: r.action,
      auditable_type: r.auditable_type,
      auditable_id: r.auditable_id,
      ip: r.ip,
      url: r.url,
      created_at: r.created_at.toISOString(),
      user: r.user ? { id: r.user.id, name: r.user.name, email: r.user.email } : null,
      actor_admin: r.actor_admin_id ? (adminMap.get(r.actor_admin_id) ?? null) : null,
    })),
    total,
    page,
    perPage,
    lastPage: Math.max(1, Math.ceil(total / perPage)),
  }
}

/** GET /api/admin/audit-log */
export const GET = handler(async (req) => {
  await requirePermission("view_settings")
  const q = parseQuery(req, querySchema)
  return ok(await listAuditLogs(q))
})

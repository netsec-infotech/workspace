import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { eloquentDate } from "../_lib/resources"
import { v1Handler } from "../_lib/http"
import { pageParam, paginatorArray, requestPath } from "../_lib/pagination"

/**
 * GET /api/v1/audit-log — the token user's audit trail (50/page).
 * Laravel returns the raw LengthAwarePaginator of AuditLog models
 * (AuditLogApiController@index), so the paginator keys are top-level and each
 * row carries every model column.
 */
export const GET = v1Handler(async (req) => {
  const { user } = await requireBearer(req)
  const perPage = 50
  const page = pageParam(req)
  const where = { user_id: user.id }

  const [total, logs] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      skip: (page - 1) * perPage,
      take: perPage,
    }),
  ])

  const data = logs.map((l) => ({
    id: l.id,
    actor_admin_id: l.actor_admin_id,
    user_id: l.user_id,
    client_id: l.client_id,
    action: l.action,
    auditable_type: l.auditable_type,
    auditable_id: l.auditable_id,
    old_values: l.old_values,
    new_values: l.new_values,
    meta: l.meta,
    ip: l.ip,
    user_agent: l.user_agent,
    url: l.url,
    created_at: eloquentDate(l.created_at),
    updated_at: eloquentDate(l.updated_at),
  }))

  return ok(paginatorArray(data, { page, perPage, total, path: requestPath(req) }))
})

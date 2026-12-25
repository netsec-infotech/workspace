import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { TOKENABLE_TYPE } from "@/modules/developer/constants"
import { eloquentDate } from "../_lib/resources"
import { v1Handler } from "../_lib/http"
import { pageParam, paginatorArray, requestPath } from "../_lib/pagination"

/**
 * GET /api/v1/notifications — the token user's database notifications (25/page).
 * Raw LengthAwarePaginator of DatabaseNotification models
 * (NotificationApiController@index): top-level paginator keys, full columns.
 */
export const GET = v1Handler(async (req) => {
  const { user } = await requireBearer(req)
  const perPage = 25
  const page = pageParam(req)
  const where = { notifiable_type: TOKENABLE_TYPE, notifiable_id: user.id }

  const [total, rows] = await Promise.all([
    prisma.notification.count({ where }),
    prisma.notification.findMany({
      where,
      orderBy: { created_at: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
  ])

  const data = rows.map((n) => ({
    id: n.id,
    type: n.type,
    notifiable_type: n.notifiable_type,
    notifiable_id: n.notifiable_id,
    data: n.data,
    read_at: eloquentDate(n.read_at),
    created_at: eloquentDate(n.created_at),
    updated_at: eloquentDate(n.updated_at),
  }))

  return ok(paginatorArray(data, { page, perPage, total, path: requestPath(req) }))
})

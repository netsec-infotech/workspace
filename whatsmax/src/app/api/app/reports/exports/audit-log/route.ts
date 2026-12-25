import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { handler, forbidden } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { isManager } from "@/app/api/app/team/_shared"
import { streamCsv, csvDate } from "@/lib/csv"

/**
 * Port of Client\Reports\ExportController@auditLog.
 *
 * Client-scoped, not workspace-scoped: the trail belongs to the tenant account.
 * A user with no client has nothing to export, which Laravel treats as a 403.
 * Administrators only (routes/client.php: audit-log export sits behind the
 * client-administrator check).
 */
export const GET = handler(async () => {
  const user = await requireUser()
  if (!user.client_id) throw forbidden()
  if (user.client_role !== "administrator" && !(await isManager(user.id, await requireWorkspaceId()))) {
    throw forbidden("Only client administrators can export the audit log.")
  }

  const where: Prisma.AuditLogWhereInput = { client_id: user.client_id }

  return streamCsv(
    "audit-log.csv",
    [
      "ID",
      "Actor User ID",
      "Client ID",
      "Action",
      "Auditable Type",
      "Auditable ID",
      "IP",
      "Created At",
    ],
    async function* () {
      let cursor = 0
      for (;;) {
        const rows = await prisma.auditLog.findMany({
          where: { ...where, id: { gt: cursor } },
          orderBy: { id: "asc" },
          take: 500,
        })
        if (rows.length === 0) return
        cursor = rows[rows.length - 1].id

        for (const r of rows) {
          yield [
            r.id,
            r.user_id ?? "",
            r.client_id ?? "",
            r.action,
            r.auditable_type ?? "",
            r.auditable_id ?? "",
            r.ip ?? "",
            csvDate(r.created_at),
          ]
        }
      }
    }
  )
})

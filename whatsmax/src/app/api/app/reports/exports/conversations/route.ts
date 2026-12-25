import { prisma } from "@/lib/db"
import { handler } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { streamCsv, csvDate } from "@/lib/csv"
import { exportRange } from "@/app/api/app/reports/exports/_range"

/**
 * Port of Client\Reports\ExportController@conversations. Optional `?from=&to=`
 * (the inbox report's range) narrows it by created_at.
 */
export const GET = handler(async (req) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const created = exportRange(req)

  return streamCsv(
    "conversations.csv",
    [
      "ID",
      "Channel",
      "Contact ID",
      "Status",
      "Assigned User ID",
      "Last Message At",
      "Created At",
    ],
    async function* () {
      let cursor = 0
      for (;;) {
        const rows = await prisma.conversation.findMany({
          where: { workspace_id: workspaceId, id: { gt: cursor }, ...created },
          orderBy: { id: "asc" },
          take: 500,
          include: { channelAccount: { select: { channel: true } } },
        })
        if (rows.length === 0) return
        cursor = rows[rows.length - 1].id

        for (const c of rows) {
          yield [
            c.id,
            c.channelAccount?.channel ?? "",
            c.contact_id,
            c.status,
            c.assigned_user_id ?? "",
            csvDate(c.last_message_at),
            csvDate(c.created_at),
          ]
        }
      }
    }
  )
})

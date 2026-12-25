import { prisma } from "@/lib/db"
import { handler } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { streamCsv, csvDate } from "@/lib/csv"
import { exportRange } from "@/app/api/app/reports/exports/_range"

/**
 * Port of Client\Reports\ExportController@aiRuns.
 *
 * AiRun has no workspace column — it hangs off the chatbot — so the export is
 * scoped by the workspace's chatbot ids. Optional `?from=&to=` (the report
 * page's range) narrows it by created_at; without them it is the full history.
 */
export const GET = handler(async (req) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const created = exportRange(req)

  const chatbots = await prisma.aiChatbot.findMany({
    where: { workspace_id: workspaceId },
    select: { id: true },
  })
  const chatbotIds = chatbots.map((c) => c.id)

  return streamCsv(
    "ai-runs.csv",
    [
      "ID",
      "Chatbot ID",
      "Model",
      "Prompt Tokens",
      "Completion Tokens",
      "Cost Cents",
      "Latency ms",
      "Status",
      "Created At",
    ],
    async function* () {
      if (chatbotIds.length === 0) return

      let cursor = 0
      for (;;) {
        const rows = await prisma.aiRun.findMany({
          where: { chatbot_id: { in: chatbotIds }, id: { gt: cursor }, ...created },
          orderBy: { id: "asc" },
          take: 500,
        })
        if (rows.length === 0) return
        cursor = rows[rows.length - 1].id

        for (const r of rows) {
          yield [
            r.id,
            r.chatbot_id ?? "",
            r.model ?? "",
            r.prompt_tokens,
            r.completion_tokens,
            r.cost_cents,
            r.latency_ms,
            r.status,
            csvDate(r.created_at),
          ]
        }
      }
    }
  )
})

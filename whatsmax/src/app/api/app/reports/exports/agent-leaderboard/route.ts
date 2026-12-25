import { handler } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { streamCsv } from "@/lib/csv"
import { agentLeaderboard } from "@/modules/analytics/client-analytics"
import { resolveRange } from "@/modules/analytics/client-range"

/**
 * Agent leaderboard CSV for the inbox report — `exportLeaderboardCsv()` in
 * Pages/client/Reports/Inbox/Index.jsx builds this client-side from the page
 * props; the port serves it so the columns and range match the table.
 */
export const GET = handler(async (req) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const url = new URL(req.url)
  const range = resolveRange({ from: url.searchParams.get("from"), to: url.searchParams.get("to") })

  return streamCsv(
    "agent-leaderboard.csv",
    ["Agent", "Conversations Handled", "Avg First Response (min)"],
    async function* () {
      for (const row of await agentLeaderboard(workspaceId, range)) {
        yield [row.name, row.handled, row.avg_first_response_min ?? ""]
      }
    }
  )
})

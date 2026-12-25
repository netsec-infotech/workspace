import { QUEUES } from "@/lib/queue"
import { markScrapeFailed, runScrape } from "@/modules/leads/services/lead-service"
import { rescoreWorkspace } from "@/modules/leads/services/pipeline-manager"
import { registerFailedHandler, registerHandler } from "../registry"

/**
 * Leads queue handlers — port of App\Modules\Leads\Jobs\ScrapeLeadsJob and
 * RescoreWorkspaceLeadsJob.
 *
 *  - leads/scrape → { jobId } : run the Google Places scrape for a
 *    LeadScrapeJob, upsert leads, meter `lead_credits`, and finalize status.
 *  - leads/rescore-workspace → { workspaceId } : requalify every lead in a
 *    workspace. Queued rather than run in the request because a workspace can
 *    hold tens of thousands of leads, each an update plus a possible
 *    qualification event.
 */
export function register(): void {
  registerHandler(QUEUES.leads, "scrape", async (data) => {
    await runScrape(Number(data.jobId))
  })

  // ScrapeLeadsJob::failed — runScrape catches its own errors, so this only
  // fires when the job dies from the outside (stalled worker, crash, restart).
  registerFailedHandler(QUEUES.leads, "scrape", async (data, err) => {
    await markScrapeFailed(Number(data.jobId), err?.message)
  })

  registerHandler(QUEUES.leads, "rescore-workspace", async (data) => {
    const workspaceId = Number(data.workspaceId)
    const count = await rescoreWorkspace(workspaceId)
    console.log(`[leads] rescored ${count} lead(s) for workspace ${workspaceId}`)
  })
}

import { z } from "zod"
import { handler, parseBody, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { enforceLimit } from "@/lib/usage"
import { dispatch, QUEUES } from "@/lib/queue"
import { createScrapeJob, markScrapeFailed } from "@/modules/leads/services/lead-service"

const scrapeSchema = z.object({
  keyword: z.string().trim().min(1).max(256),
  location: z.string().trim().min(1).max(256),
  radius_meters: z.coerce.number().int().min(100).max(50000).optional(),
})

export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const body = await parseBody(req, scrapeSchema)

  // Enforce the lead-credit plan quota before doing any work (EnforceLimit
  // parity). `lead_credits` is the metered key; the plan limit lives under
  // `lead_credits_per_month`.
  await enforceLimit(workspaceId, "lead_credits_per_month", "lead_credits")

  const job = await createScrapeJob(workspaceId, body)

  // ScrapeLeadsJob::dispatch($job->id)->onQueue('leads') — tries = 2. Always
  // queued: with no Google Places key the worker fails the job with
  // "Google Places API key not configured." (Laravel parity) instead of
  // fabricating businesses. jobId keeps a double-submit from queueing twice.
  try {
    await dispatch(QUEUES.leads, "scrape", { jobId: job.id }, { attempts: 2, jobId: `scrape-${job.id}` })
  } catch (err) {
    // Queue unreachable: do not leave a row that says "pending" forever.
    await markScrapeFailed(job.id, "Could not queue the scrape job — is the queue (Redis) running?")
    throw err
  }
  return created(job)
})

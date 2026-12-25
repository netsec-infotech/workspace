import { dispatch, QUEUES } from "@/lib/queue"

/** Deduplication id for the per-workspace rescore — no ":" (BullMQ rejects it in ids). */
export function rescoreDedupId(workspaceId: number): string {
  return `rescore-workspace-${workspaceId}`
}

/**
 * Queue RescoreWorkspaceLeadsJob for a workspace.
 *
 * One rescore per workspace in flight: a double-click must not double the work.
 * This uses BullMQ `deduplication` (simple mode) rather than a custom `jobId`:
 * a jobId would survive in the completed set (`removeOnComplete: 1000`) and
 * BullMQ silently ignores an add whose id still exists, so the second and every
 * later rescore would be a no-op. The deduplication key is released as soon as
 * the job completes or fails.
 */
export async function dispatchWorkspaceRescore(workspaceId: number) {
  return dispatch(
    QUEUES.leads,
    "rescore-workspace",
    { workspaceId },
    { attempts: 1, deduplication: { id: rescoreDedupId(workspaceId) } }
  )
}

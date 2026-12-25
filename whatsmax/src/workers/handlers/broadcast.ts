import { QUEUES } from "@/lib/queue"
import {
  handleLaunch,
  handleChunk,
  handleFinalize,
  handleSendMessage,
} from "@/modules/broadcasting/services/launcher"
import { registerHandler } from "../registry"

/**
 * Broadcast delivery handlers (broadcast queue) — the async campaign engine.
 *
 *  - launch       → materialise recipients + fan out chunk jobs (staggered ~5s)
 *  - chunk        → fan out per-recipient send jobs (throttled ~100ms = 10/s)
 *  - send-message → send one message; tries=3, fixed 60s backoff
 *  - finalize     → reconcile totals and complete/fail the campaign
 *
 * Wire this into the worker entrypoint by calling `register()`.
 */
export function register(): void {
  registerHandler(QUEUES.broadcast, "launch", async (data) => {
    await handleLaunch(Number(data.campaignId))
  })

  registerHandler(QUEUES.broadcast, "chunk", async (data) => {
    await handleChunk(Number(data.campaignId), (data.contactIds ?? []).map(Number))
  })

  registerHandler(QUEUES.broadcast, "send-message", async (data) => {
    await handleSendMessage(Number(data.campaignId), Number(data.contactId))
  })

  registerHandler(QUEUES.broadcast, "finalize", async (data) => {
    await handleFinalize(Number(data.campaignId), Number(data.attempt ?? 1))
  })
}

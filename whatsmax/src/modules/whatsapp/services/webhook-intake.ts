import { QUEUES, dispatch } from "@/lib/queue"
import { entryEventKey } from "@/modules/whatsapp/services/inbound-mapping"
import {
  claimWebhookEvent,
  processWhatsappPayload,
  releaseWebhookEvent,
  type WhatsappWebhookPayload,
} from "@/modules/whatsapp/services/inbound"

/**
 * Webhook intake shared by the per-WABA and global WhatsApp webhook routes —
 * port of WhatsappWebhookController::receive after signature verification:
 * dedupe at the entry level, then hand the payload to the `inbound` queue and
 * answer Meta immediately (ProcessInboundMessageJob: 5 tries with back-off).
 */

/** Provider key of the entry-level idempotency rows (Laravel: `whatsapp`). */
export const ENTRY_DEDUP_PROVIDER = "whatsapp"

export const INBOUND_JOB = "whatsapp-webhook"

/** 5 tries, exponential back-off 30 s → 60 s → 120 s → 240 s. */
export const INBOUND_JOB_OPTS = {
  attempts: 5,
  backoff: { type: "exponential" as const, delay: 30_000 },
}

export type IntakeResult = "duplicate" | "queued" | "processed-inline" | "failed"

export async function intakeWhatsappWebhook(
  payload: Record<string, unknown>,
  source: string
): Promise<IntakeResult> {
  const entries = Array.isArray(payload.entry) ? (payload.entry as Record<string, unknown>[]) : []

  // Deduplicate per entry before dispatching. A null key (no identifiable
  // event) fails open and is processed.
  const fresh: Record<string, unknown>[] = []
  const claimedKeys: string[] = []
  for (const entry of entries) {
    const key = entryEventKey(entry)
    if (key === null) {
      fresh.push(entry)
    } else if (await claimWebhookEvent(ENTRY_DEDUP_PROVIDER, key)) {
      fresh.push(entry)
      claimedKeys.push(key)
    }
  }
  if (fresh.length === 0) return "duplicate"

  const job = { ...payload, entry: fresh }

  try {
    await dispatch(QUEUES.inbound, INBOUND_JOB, { payload: job, source }, INBOUND_JOB_OPTS)
    return "queued"
  } catch (err) {
    console.error(`[${source}] enqueue failed — processing inline:`, (err as Error).message)
  }

  // Redis unavailable: process synchronously rather than lose the event. If
  // that fails too, release the claims so Meta's retry is not deduped away.
  try {
    await processWhatsappPayload(job as WhatsappWebhookPayload)
    return "processed-inline"
  } catch (err) {
    console.error(`[${source}] inline processing failed:`, (err as Error).message)
    for (const key of claimedKeys) await releaseWebhookEvent(ENTRY_DEDUP_PROVIDER, key)
    return "failed"
  }
}

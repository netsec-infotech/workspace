import { QUEUES } from "@/lib/queue"
import { processWhatsappPayload } from "@/modules/whatsapp/services/inbound"
import { INBOUND_JOB } from "@/modules/whatsapp/services/webhook-intake"
import { registerFailedHandler, registerHandler } from "../registry"

/**
 * WhatsApp inbound webhook handler — port of ProcessInboundMessageJob.
 *  - inbound/whatsapp-webhook → { payload, source } runs the inbound processor.
 *
 * Dispatched by the webhook routes with attempts=5 + exponential back-off. The
 * processor throws on a transient failure (after releasing the affected
 * idempotency rows), which is what makes BullMQ retry the job.
 */
export function register(): void {
  registerHandler(QUEUES.inbound, INBOUND_JOB, async (data) => {
    if (!data?.payload || typeof data.payload !== "object") return
    await processWhatsappPayload(data.payload)
  })

  // ProcessInboundMessageJob::failed — attempts exhausted.
  registerFailedHandler(QUEUES.inbound, INBOUND_JOB, async (data, error) => {
    const entries = Array.isArray(data?.payload?.entry) ? data.payload.entry : []
    console.error("[whatsapp-inbound] job failed permanently", {
      error: error.message,
      source: data?.source ?? null,
      entry_ids: entries.map((e: { id?: string }) => e?.id ?? null),
    })
  })
}

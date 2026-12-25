import { QUEUES } from "@/lib/queue"
import { syncTemplatesForWaba } from "@/modules/whatsapp/services/template-status"
import { registerHandler } from "../registry"

/**
 * WhatsApp template sync handler — port of TemplateSyncJob.
 *  - whatsapp/syncTemplates → { wabaDbId } pulls templates from Meta and upserts.
 *
 * Dispatched after embedded signup and by the daily sync-whatsapp-templates task.
 */
export function register(): void {
  registerHandler(QUEUES.whatsapp, "syncTemplates", async (data) => {
    const wabaDbId = Number(data.wabaDbId)
    if (!wabaDbId) return
    await syncTemplatesForWaba(wabaDbId)
  })
}

import { prisma } from "@/lib/db"
import { dispatch, QUEUES } from "@/lib/queue"
import type { ScheduledTask } from "./index"

/**
 * Daily WhatsApp template sync — dispatches a TemplateSyncJob-equivalent per
 * WABA so Meta-side approvals/rejections/edits reconcile into local rows.
 * routes/console.php:34 — `WhatsappBusinessAccount::all()` (every WABA, not just
 * active ones) on Schedule::daily() = 00:00.
 */
export const syncWhatsappTemplates: ScheduledTask = {
  name: "sync-whatsapp-templates",
  cron: "0 0 * * *",
  async run() {
    const wabas = await prisma.whatsappBusinessAccount.findMany({ select: { id: true } })
    for (const waba of wabas) {
      await dispatch(QUEUES.whatsapp, "syncTemplates", { wabaDbId: waba.id }).catch((e) => {
        console.warn("[scheduler] sync-whatsapp-templates dispatch failed", {
          wabaDbId: waba.id,
          error: (e as Error).message,
        })
      })
    }
    if (wabas.length > 0) {
      console.info(`[scheduler] sync-whatsapp-templates: dispatched ${wabas.length} WABA sync job(s)`)
    }
  },
}

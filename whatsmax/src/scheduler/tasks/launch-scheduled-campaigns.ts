import { prisma } from "@/lib/db"
import { QUEUES, dispatch } from "@/lib/queue"
import type { ScheduledTask } from "./index"

/**
 * Every minute, enqueue the launch job for campaigns whose scheduled time has
 * arrived — port of LaunchScheduledCampaignsJob. Campaigns sit in `queued` with
 * a future `schedule_at`; once due they are dispatched onto the broadcast queue.
 */
export const launchScheduledCampaigns: ScheduledTask = {
  name: "launch-scheduled-campaigns",
  cron: "* * * * *",
  async run() {
    const due = await prisma.campaign.findMany({
      where: {
        status: "queued",
        schedule_at: { not: null, lte: new Date() },
      },
      select: { id: true },
    })
    for (const campaign of due) {
      await dispatch(QUEUES.broadcast, "launch", { campaignId: campaign.id }, { attempts: 2 })
    }
    if (due.length > 0) {
      console.info(`[scheduler] launch-scheduled-campaigns: dispatched ${due.length} campaign(s)`)
    }
  },
}

import { resetUsageMeters } from "./reset-usage-meters"
import { pruneInboundWebhookEvents } from "./prune-inbound-webhook-events"
import { pruneStaleAutomationRunsTask } from "./prune-stale-automation-runs"
import { launchScheduledCampaigns } from "./launch-scheduled-campaigns"
import { dispatchScheduledPosts } from "./dispatch-scheduled-posts"
import { refreshSocialTokens } from "./refresh-social-tokens"
import { syncWhatsappTemplates } from "./sync-whatsapp-templates"
import { checkAbandonedCarts } from "./check-abandoned-carts"
import { billingChargeRecurring } from "./billing-charge-recurring"
import { billingExpireTrials } from "./billing-expire-trials"
import { billingSync } from "./billing-sync"
import { notifyTrialEnding } from "./notify-trial-ending"
import { weeklyDigest } from "./weekly-digest"

/**
 * Scheduled task registry — the Next.js equivalent of routes/console.php.
 * To add a task: create src/scheduler/tasks/<name>.ts exporting a
 * ScheduledTask, import it here and append it to the array.
 *
 * Note: the every-minute heartbeat (SystemSetting `cron.last_run`) is written
 * by the tick loop itself in src/scheduler/index.ts, not as a task.
 */

export interface ScheduledTask {
  name: string
  /** 5-field cron: minute hour day-of-month month day-of-week. */
  cron: string
  /**
   * Seconds before the cross-process overlap lock (src/scheduler/lock.ts)
   * expires if the process dies mid-run. The lock is renewed while the task is
   * alive, so the default (30 minutes) rarely needs changing.
   */
  lockTtlSeconds?: number
  run(): Promise<void>
}

export const tasks: ScheduledTask[] = [
  resetUsageMeters,
  pruneInboundWebhookEvents,
  pruneStaleAutomationRunsTask,
  launchScheduledCampaigns,
  dispatchScheduledPosts,
  refreshSocialTokens,
  syncWhatsappTemplates,
  checkAbandonedCarts,
  billingChargeRecurring,
  billingExpireTrials,
  billingSync,
  notifyTrialEnding,
  weeklyDigest,
]

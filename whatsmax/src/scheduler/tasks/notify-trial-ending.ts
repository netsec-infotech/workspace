import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { notifyUsers } from "@/lib/notifications"
import { renderEmailTemplate } from "@/lib/mail-templates"
import type { ScheduledTask } from "./index"

/**
 * Notify users whose trial ends in DAYS_AHEAD days — the port of
 * `notifications:trial-ending --days=3` (daily at 09:00).
 *
 * The query covers the whole target calendar day rather than an instant, so a
 * trial ending at 23:50 is not missed; `trial_reminder_sent_at` guards against
 * duplicate sends across runs.
 */

const DAYS_AHEAD = 3

function dayBounds(daysFromNow: number): { start: Date; end: Date } {
  const target = new Date()
  target.setDate(target.getDate() + daysFromNow)
  const start = new Date(target)
  start.setHours(0, 0, 0, 0)
  const end = new Date(target)
  end.setHours(23, 59, 59, 999)
  return { start, end }
}

function formatDate(date: Date | null): string {
  if (!date) return "—"
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

export const notifyTrialEnding: ScheduledTask = {
  name: "notify-trial-ending",
  cron: "0 9 * * *",
  async run() {
    const { start, end } = dayBounds(DAYS_AHEAD)

    const subscriptions = await prisma.subscription.findMany({
      where: {
        status: "trialing",
        trial_reminder_sent_at: null,
        trial_ends_at: { gte: start, lte: end },
      },
      include: { user: true, plan: true },
    })

    const billingUrl = `${(env.appUrl || "").replace(/\/$/, "")}/app/billing`
    let count = 0

    for (const subscription of subscriptions) {
      const { user, plan } = subscription
      if (!user || !plan) continue

      const trialEndsAt = formatDate(subscription.trial_ends_at)
      const message = `Your ${plan.name} trial ends in ${DAYS_AHEAD} day(s).`

      try {
        const mail = await renderEmailTemplate("trial_ending", {
          app_name: env.appName,
          user_name: user.name,
          plan_name: plan.name,
          days_remaining: DAYS_AHEAD,
          trial_ends_at: trialEndsAt,
          billing_url: billingUrl,
        })

        await notifyUsers([user.id], "trial_ending", {
          type: "trial_ending",
          title: "Trial ending soon",
          plan_name: plan.name,
          days_remaining: DAYS_AHEAD,
          trial_ends_at: trialEndsAt,
          message,
          url: billingUrl,
        }, {
          mail: mail ?? undefined,
          push: true,
        })

        // Stamped only after a successful dispatch, so a transient mail failure
        // does not silently consume the one reminder this trial gets.
        await prisma.subscription.update({
          where: { id: subscription.id },
          data: { trial_reminder_sent_at: new Date() },
        })
        count++
      } catch (e) {
        console.error(
          `[scheduler] notify-trial-ending sub #${subscription.id} error:`,
          (e as Error).message
        )
      }
    }

    if (count > 0) {
      console.info(
        `[scheduler] notify-trial-ending: notified ${count} subscription(s) ending in ${DAYS_AHEAD} day(s)`
      )
    }
  },
}

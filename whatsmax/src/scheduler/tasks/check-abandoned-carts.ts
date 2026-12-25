import { sweepAbandonedCarts } from "@/modules/ecommerce/services/abandoned-cart"
import type { ScheduledTask } from "./index"

/**
 * Safety-net sweep for abandoned carts: fires cart.abandoned for checkouts that
 * passed their abandonment window without converting and never received (or lost)
 * their delayed check job. The webhook processor still schedules a precise
 * delayed job per cart; this catches stragglers. Runs every 5 minutes.
 */
export const checkAbandonedCarts: ScheduledTask = {
  name: "check-abandoned-carts",
  cron: "*/5 * * * *",
  async run() {
    const swept = await sweepAbandonedCarts()
    if (swept > 0) {
      console.info(`[scheduler] check-abandoned-carts: processed ${swept} cart(s)`)
    }
  },
}

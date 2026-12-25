import "@/lib/load-env"

import { tasks } from "./tasks"
import { tick } from "./runner"

/**
 * Long-running scheduler daemon (`npm run scheduler`) — the Next.js equivalent of
 * running the Laravel scheduler under supervisor. It ticks once immediately,
 * then every minute on the minute boundary.
 *
 * Deployments that prefer a plain crontab entry should use the one-shot
 * entrypoint instead (`npm run scheduler:once` / `node scripts/scheduler`), which
 * is what the admin Cron setup page prints.
 *
 * The cron matcher and tick live in ./runner so they can be imported (by the
 * one-shot entrypoint, the admin UI and tests) without booting a daemon.
 */

export { cronMatches, tick, dueTasks, writeHeartbeat } from "./runner"

async function start(): Promise<void> {
  console.info(
    `[scheduler] started — ${tasks.length} task(s): ${tasks.map((t) => t.name).join(", ") || "none"}`
  )

  await tick()

  const untilNextMinute = 60_000 - (Date.now() % 60_000)
  setTimeout(() => {
    void tick()
    setInterval(() => void tick(), 60_000)
  }, untilNextMinute)
}

process.on("SIGINT", () => process.exit(0))
process.on("SIGTERM", () => process.exit(0))

void start()

import { handler, ok } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { prisma } from "@/lib/db"

export interface HeartbeatStatus {
  last_run: string | null
  status: "active" | "stale" | "inactive"
  seconds_ago: number | null
}

/**
 * The scheduler ("node scripts/scheduler") writes a SystemSetting row
 * `cron.last_run` (ISO timestamp) every minute. Reading it back lets the admin
 * verify the cron entry is actually firing — the Next.js equivalent of the
 * Laravel CronSetupController heartbeat cache key.
 */
export async function readHeartbeat(): Promise<HeartbeatStatus> {
  const row = await prisma.systemSetting.findUnique({ where: { key: "cron.last_run" } })
  const raw = row?.value ?? null
  if (!raw) return { last_run: null, status: "inactive", seconds_ago: null }

  const ts = Date.parse(raw)
  if (Number.isNaN(ts)) return { last_run: null, status: "inactive", seconds_ago: null }

  const secondsAgo = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  const status: HeartbeatStatus["status"] =
    secondsAgo <= 120 ? "active" : secondsAgo <= 3600 ? "stale" : "inactive"

  return { last_run: new Date(ts).toISOString(), status, seconds_ago: secondsAgo }
}

/** GET /api/admin/cron/heartbeat */
export const GET = handler(async () => {
  await requirePermission("view_settings")
  return ok(await readHeartbeat())
})

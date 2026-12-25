import { prisma } from "@/lib/db"
import { HttpError } from "@/lib/api"
import { effectiveSubscription } from "@/modules/billing/service"

/**
 * Plan usage metering + enforcement — port of the Laravel UsageMeter model and
 * EnforceLimit middleware. Meters are keyed (workspace_id, metric, period)
 * where period is the integer YYYYMM month, exactly like UsageMeter::track()
 * (`(int) now()->format('Ym')`).
 */

/** Integer YYYYMM for the current (UTC) month. */
export function currentPeriod(date = new Date()): number {
  return date.getUTCFullYear() * 100 + (date.getUTCMonth() + 1)
}

/** Increment a workspace's meter for the current month (upsert + atomic increment). */
export async function trackUsage(
  workspaceId: number,
  metric: string,
  amount = 1
): Promise<void> {
  const period = currentPeriod()
  const where = {
    workspace_id_metric_period: { workspace_id: workspaceId, metric, period },
  }
  await prisma.usageMeter.upsert({
    where,
    create: { workspace_id: workspaceId, metric, period, value: 0 },
    update: {},
  })
  await prisma.usageMeter.update({
    where,
    data: { value: { increment: amount } },
  })
}

/** Current-month usage for a metric (0 when no meter row exists). */
export async function getUsage(workspaceId: number, metric: string): Promise<number> {
  const row = await prisma.usageMeter.findUnique({
    where: {
      workspace_id_metric_period: {
        workspace_id: workspaceId,
        metric,
        period: currentPeriod(),
      },
    },
    select: { value: true },
  })
  return row?.value ?? 0
}

/**
 * The Plan.limits JSON for a workspace: workspace → owner user (falling back
 * to the first user attached to the workspace) → effective subscription →
 * plan. Empty object when there is no active plan (everything unlimited,
 * matching EnforceLimit's `null = unlimited`).
 */
export async function getPlanLimits(
  workspaceId: number
): Promise<Record<string, number | null>> {
  const workspace = await prisma.workspace.findUnique({ where: { id: workspaceId } })
  if (!workspace) return {}

  let owner = workspace.owner_id
    ? await prisma.user.findUnique({ where: { id: workspace.owner_id } })
    : null
  if (!owner) {
    owner = await prisma.user.findFirst({
      where: { workspace_id: workspaceId },
      orderBy: { id: "asc" },
    })
  }
  if (!owner) return {}

  const effective = await effectiveSubscription(owner)
  const limits = effective?.plan.limits
  if (limits && typeof limits === "object" && !Array.isArray(limits)) {
    return limits as Record<string, number | null>
  }
  return {}
}

/**
 * Throw HttpError(402) when the workspace has exhausted a plan limit — the port
 * of the `limit:<limitKey>,<meterKey>` route middleware (EnforceLimit.php).
 *
 * Call it BEFORE the side effect, then `trackUsage(workspaceId, meterKey)` after
 * it succeeded, exactly where Laravel attaches the middleware:
 *
 *   route                                   limit key                    meter key
 *   campaign launch (web + v1)              campaigns_per_month          campaigns
 *   inbox reply / share-product (WhatsApp)  whatsapp_messages_per_month  whatsapp_messages
 *   social post store / bulk / v1           social_posts_per_month       social_posts
 *   leads scrape                            leads_per_month              leads
 *   knowledge-base create                   knowledge_bases              knowledge_bases
 *   chatbot playground                      ai_messages_per_month        ai_messages
 *
 * Semantics (EnforceLimit::handle): a missing / null limit means unlimited; the
 * port also treats a negative limit (-1, the admin plan form's "unlimited") as
 * unlimited. `usage >= limit` → 402 with `{ upgrade_required, limit, current,
 * key }` so the client can offer the upgrade path. Meters are per calendar
 * month (usage_meters.period = YYYYMM).
 */
/**
 * Enforce a COUNT-based plan limit (connected accounts, chatbots) rather than a
 * monthly meter.
 *
 * `enforceLimit` compares against `usage_meters`, which resets every calendar
 * month — right for "messages per month", wrong for "how many numbers may this
 * workspace have connected", where deleting and re-adding an account would
 * otherwise consume quota forever and the count would reset each month.
 *
 * Same unlimited semantics and same 402 payload as `enforceLimit`.
 */
export async function enforceCountLimit(
  workspaceId: number,
  limitKey: string,
  current: number
): Promise<void> {
  const limits = await getPlanLimits(workspaceId)
  const limit = limits[limitKey]
  if (limit === null || limit === undefined) return
  const numericLimit = Number(limit)
  if (!Number.isFinite(numericLimit) || numericLimit < 0) return

  if (current >= numericLimit) {
    throw new HttpError(402, "Plan limit reached.", {
      upgrade_required: true,
      limit: numericLimit,
      current,
      key: limitKey,
    })
  }
}

export async function enforceLimit(
  workspaceId: number,
  limitKey: string,
  meterKey: string = limitKey
): Promise<void> {
  const limits = await getPlanLimits(workspaceId)
  const limit = limits[limitKey]
  if (limit === null || limit === undefined) return
  const numericLimit = Number(limit)
  if (!Number.isFinite(numericLimit) || numericLimit < 0) return

  const usage = await getUsage(workspaceId, meterKey || limitKey)
  if (usage >= numericLimit) {
    throw new HttpError(402, "Plan limit reached.", {
      upgrade_required: true,
      limit: numericLimit,
      current: usage,
      key: limitKey,
    })
  }
}

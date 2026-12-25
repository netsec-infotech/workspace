/**
 * Async campaign delivery orchestration — port of LaunchCampaignJob,
 * DispatchCampaignChunkJob, and FinalizeCampaignJob.
 *
 * Flow (all on the `broadcast` queue):
 *   launch  → materialise recipients, chunk audience into 1000, dispatch a
 *             `chunk` job per chunk staggered ~5s apart, then schedule finalize.
 *   chunk   → dispatch a `send-message` job per recipient staggered ~100ms
 *             apart (10 msg/s throttle).
 *   finalize→ reconcile totals; self-reschedule while recipients remain queued,
 *             then mark completed/failed, fire `campaign.completed` and notify
 *             the workspace (CampaignCompleted event in Laravel).
 */

import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { QUEUES, dispatch } from "@/lib/queue"
import { emitDomainEvent } from "@/lib/bus"
import { notifyUsers } from "@/lib/notifications"
import { tryRedis } from "@/lib/redis"
import { resolveEligibleContactIds } from "./audience"
import { sendCampaignMessage } from "./delivery"
import { updateCampaignTotals } from "./totals"

const CHUNK_SIZE = 1000
const CHUNK_STAGGER_MS = 5000
const MESSAGE_THROTTLE_MS = 100
const SEND_ATTEMPTS = 3
const SEND_BACKOFF_MS = 60_000
const FINALIZE_MAX_ATTEMPTS = 1440

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
  return out
}

/** launch job — materialise recipients and fan out chunk jobs. */
export async function handleLaunch(campaignId: number): Promise<void> {
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } })
  if (!campaign || campaign.status !== "queued") return

  await prisma.campaign.update({ where: { id: campaignId }, data: { status: "sending" } })

  const contactIds = await resolveEligibleContactIds(campaign)

  if (contactIds.length === 0) {
    const existingTotals =
      campaign.totals_json && typeof campaign.totals_json === "object" && !Array.isArray(campaign.totals_json)
        ? (campaign.totals_json as Record<string, unknown>)
        : {}
    await prisma.campaign.update({
      where: { id: campaignId },
      data: {
        status: "failed",
        totals_json: {
          ...existingTotals,
          total: 0,
          failed_reason: "No matching contacts for audience.",
        } as unknown as Prisma.InputJsonValue,
      },
    })
    console.warn("[campaign.launch.empty_audience]", {
      workspace_id: campaign.workspace_id,
      campaign_id: campaignId,
      audience_type: campaign.audience_type,
      audience_ref: campaign.audience_ref,
    })
    return
  }

  const chunks = chunk(contactIds, CHUNK_SIZE)
  let totalChunks = 0
  let totalNew = 0

  for (let i = 0; i < chunks.length; i++) {
    const chunkIds = chunks[i]

    // Idempotent recipient insert — re-launching a paused campaign must not
    // violate the unique (campaign_id, contact_id) index.
    await prisma.campaignRecipient.createMany({
      data: chunkIds.map((contact_id) => ({ campaign_id: campaignId, contact_id, status: "queued" as const })),
      skipDuplicates: true,
    })

    // Only (re)send rows that are still queued in this chunk.
    const queued = await prisma.campaignRecipient.findMany({
      where: { campaign_id: campaignId, status: "queued", contact_id: { in: chunkIds } },
      select: { contact_id: true },
    })
    const queuedIds = queued.map((q) => q.contact_id)
    if (queuedIds.length === 0) continue

    totalNew += queuedIds.length
    totalChunks++

    await dispatch(
      QUEUES.broadcast,
      "chunk",
      { campaignId, contactIds: queuedIds },
      { delay: i * CHUNK_STAGGER_MS, attempts: 2 }
    )
  }

  if (totalNew === 0) {
    // All recipients already processed (resume of a completed campaign).
    await updateCampaignTotals(campaignId)
    return
  }

  const finalizeDelay = Math.max(60, totalChunks * 5 + 60) * 1000
  await dispatch(
    QUEUES.broadcast,
    "finalize",
    { campaignId, attempt: 1 },
    { delay: finalizeDelay, attempts: 1 }
  )
}

/** chunk job — fan out per-recipient send jobs with a throttle. */
export async function handleChunk(campaignId: number, contactIds: number[]): Promise<void> {
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } })
  if (!campaign || campaign.status === "failed") return

  for (let i = 0; i < contactIds.length; i++) {
    await dispatch(
      QUEUES.broadcast,
      "send-message",
      { campaignId, contactId: contactIds[i] },
      {
        delay: i * MESSAGE_THROTTLE_MS,
        attempts: SEND_ATTEMPTS,
        backoff: { type: "fixed", delay: SEND_BACKOFF_MS },
      }
    )
  }
}

/** send-message job — send one message, lazily refreshing totals. */
export async function handleSendMessage(campaignId: number, contactId: number): Promise<void> {
  await sendCampaignMessage(campaignId, contactId)
  // Lazy refresh ~1% of the time; finalize does the authoritative pass.
  if (Math.floor(Math.random() * 100) === 0) {
    await updateCampaignTotals(campaignId)
  }
}

/** finalize job — reconcile and complete/fail the campaign. */
export async function handleFinalize(campaignId: number, attempt = 1): Promise<void> {
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } })
  if (!campaign) return

  // Paused campaigns wait for resume; don't auto-complete.
  if (campaign.status === "paused") return

  if (["completed", "failed", "draft"].includes(campaign.status)) {
    await updateCampaignTotals(campaignId)
    return
  }

  const stillQueued = await prisma.campaignRecipient.count({
    where: { campaign_id: campaignId, status: "queued" },
  })

  if (stillQueued > 0 && attempt < FINALIZE_MAX_ATTEMPTS) {
    await dispatch(
      QUEUES.broadcast,
      "finalize",
      { campaignId, attempt: attempt + 1 },
      { delay: 60_000, attempts: 1 }
    )
    return
  }

  const grouped = await prisma.campaignRecipient.groupBy({
    by: ["status"],
    where: { campaign_id: campaignId },
    _count: true,
  })
  const counts: Record<string, number> = {}
  for (const g of grouped) counts[g.status] = g._count

  const sent = (counts.sent ?? 0) + (counts.delivered ?? 0) + (counts.read ?? 0)
  const failed = counts.failed ?? 0
  const total = sent + failed + (counts.queued ?? 0)

  const newStatus = total === 0 || (failed > 0 && sent === 0) ? "failed" : "completed"

  // Atomic guard: only one worker transitions the campaign out of the active state.
  const affected = await prisma.campaign.updateMany({
    where: { id: campaignId, status: { notIn: ["completed", "failed", "draft"] } },
    data: { status: newStatus },
  })
  if (affected.count === 0) return

  const totals = await updateCampaignTotals(campaignId)

  // CampaignCompleted::dispatch($campaign->fresh()) — Laravel listeners:
  //  1. DispatchOutboundWebhookListener::handleCampaignCompleted → `campaign.completed`
  //  2. SendCampaignCompletedNotification → database + broadcast + mail (+ push)
  // (AutomationTriggerListener deliberately ignores it: no per-contact trigger.)
  await emitDomainEvent("campaign.completed", {
    workspace_id: campaign.workspace_id,
    event: "campaign.completed",
    campaign: {
      id: campaignId,
      uuid: campaign.uuid,
      name: campaign.name,
      channel: campaign.channel,
      status: newStatus,
      totals,
    },
  })

  await notifyCampaignCompleted(
    { id: campaignId, uuid: campaign.uuid, name: campaign.name, workspace_id: campaign.workspace_id },
    sent,
    failed
  )
}

/** Port of SendCampaignCompletedNotification + CampaignCompletedNotification. */
async function notifyCampaignCompleted(
  campaign: { id: number; uuid: string; name: string; workspace_id: number },
  sent: number,
  failed: number
): Promise<void> {
  try {
    // 5-minute dedupe (Cache::add) — belt and braces on top of the atomic guard.
    const fresh = await tryRedis(
      (r) => r.set(`notif_campaign_completed:${campaign.id}`, "1", "EX", 300, "NX"),
      "OK" as string | null
    )
    if (fresh === null) return

    const users = await prisma.user.findMany({
      where: { workspace_id: campaign.workspace_id },
      select: { id: true },
    })
    if (users.length === 0) return

    const escaped = escapeHtml(campaign.name)
    await notifyUsers(
      users.map((u) => u.id),
      "campaign_completed",
      {
        type: "campaign_completed",
        campaign_id: campaign.id,
        name: campaign.name,
        sent,
        failed,
        url: `/app/campaigns/${campaign.uuid}`,
      },
      {
        mail: {
          subject: `Campaign "${campaign.name}" completed`,
          html:
            `<p>Your campaign "${escaped}" has finished sending.</p>` +
            `<p>Sent: ${sent}, Failed: ${failed}</p>`,
        },
      }
    )
  } catch (err) {
    console.warn("[campaign.completed] notification failed:", (err as Error).message)
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

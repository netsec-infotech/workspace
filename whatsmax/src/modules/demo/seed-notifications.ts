import type { Prisma, PrismaClient } from "@prisma/client"
import { randomUUID } from "crypto"
import { type Rand } from "./support"

/**
 * The bell. Every notification is generated FROM a row that exists — the
 * campaign that finished, the automation run that failed, the payment that was
 * declined — so clicking through from a notification lands on the thing it
 * describes instead of a 404.
 *
 * Data keys match what `describeNotification()` reads (name/sent/failed for a
 * campaign, automation/error for a run, amount/currency for billing).
 */

const NOTIFIABLE_TYPE = "App\\Models\\User"

export async function seedNotifications(
  prisma: PrismaClient,
  workspaceId: number,
  ownerId: number,
  agents: { id: number; name: string }[],
  rand: Rand
): Promise<void> {
  const existing = await prisma.notification.count({
    where: { notifiable_type: NOTIFIABLE_TYPE, notifiable_id: ownerId },
  })
  if (existing > 0) return

  const rows: Prisma.NotificationCreateManyInput[] = []
  const push = (
    userId: number,
    type: string,
    data: Record<string, unknown>,
    createdAt: Date,
    read: boolean
  ) => {
    rows.push({
      id: randomUUID(),
      type,
      notifiable_type: NOTIFIABLE_TYPE,
      notifiable_id: userId,
      data: { type, ...data } as Prisma.InputJsonValue,
      read_at: read ? new Date(createdAt.getTime() + rand.int(4, 900) * 60_000) : null,
      created_at: createdAt,
    })
  }

  // ── Welcome + subscription lifecycle ──────────────────────────────────────
  const owner = await prisma.user.findUnique({
    where: { id: ownerId },
    select: { created_at: true },
  })
  if (owner) {
    push(ownerId, "user_welcome", { name: "SpaGreen Wellness", url: "/app" }, owner.created_at, true)
  }
  const subscription = await prisma.subscription.findFirst({
    where: { user_id: ownerId },
    include: { plan: { select: { name: true } } },
  })
  if (subscription?.starts_at) {
    push(
      ownerId,
      "subscription_started",
      { name: subscription.plan.name, url: "/app/subscription" },
      subscription.trial_ends_at ?? subscription.starts_at,
      true
    )
  }

  // ── Billing: the declined charge ──────────────────────────────────────────
  const failedPayment = await prisma.paymentTransaction.findFirst({
    where: { user_id: ownerId, status: "failed" },
    orderBy: { created_at: "desc" },
  })
  if (failedPayment) {
    push(
      ownerId,
      "billing_failed",
      {
        amount: (failedPayment.amount_cents / 100).toFixed(2),
        currency: failedPayment.currency_code ?? "USD",
        url: "/app/billing",
      },
      failedPayment.created_at,
      true
    )
  }

  // ── Campaigns that finished ───────────────────────────────────────────────
  const campaigns = await prisma.campaign.findMany({
    where: { workspace_id: workspaceId, status: { in: ["completed", "failed"] } },
    select: { uuid: true, name: true, totals_json: true, updated_at: true, created_at: true },
  })
  for (const campaign of campaigns) {
    const totals = (campaign.totals_json ?? {}) as Record<string, number>
    const sent = (totals.sent ?? 0) + (totals.delivered ?? 0) + (totals.read ?? 0)
    push(
      ownerId,
      "campaign_completed",
      {
        name: campaign.name,
        sent: String(sent),
        failed: String(totals.failed ?? 0),
        url: `/app/campaigns/${campaign.uuid}`,
      },
      campaign.created_at,
      true
    )
  }

  // ── Automation failures ───────────────────────────────────────────────────
  const failedRuns = await prisma.automationRun.findMany({
    where: { status: "failed", automation: { workspace_id: workspaceId } },
    orderBy: { created_at: "desc" },
    take: 6,
    include: { automation: { select: { uuid: true, name: true } } },
  })
  for (const [index, run] of failedRuns.entries()) {
    push(
      ownerId,
      "automation_failed",
      {
        automation: run.automation.name,
        error: run.error ?? "Run failed.",
        url: `/app/automations/${run.automation.uuid}/runs`,
      },
      run.created_at,
      index > 1
    )
  }

  // ── Inbox: unanswered threads and assignments ─────────────────────────────
  const liveConversations = await prisma.conversation.findMany({
    where: { workspace_id: workspaceId, status: { in: ["open", "pending"] }, unread_count: { gt: 0 } },
    orderBy: { last_message_at: "desc" },
    take: 12,
    include: { contact: { select: { first_name: true, last_name: true } } },
  })
  for (const [index, conversation] of liveConversations.entries()) {
    const contactName = [conversation.contact.first_name, conversation.contact.last_name]
      .filter(Boolean)
      .join(" ")
    const target = conversation.assigned_user_id ?? ownerId
    push(
      target,
      "new_message",
      { contact_name: contactName, url: `/app/inbox/${conversation.uuid}` },
      conversation.last_message_at ?? conversation.created_at,
      index > 4
    )
    if (conversation.assigned_user_id && conversation.assigned_user_id !== ownerId && index < 4) {
      push(
        conversation.assigned_user_id,
        "conversation_assigned",
        {
          contact_name: contactName,
          assigned_by: agents[0].name,
          url: `/app/inbox/${conversation.uuid}`,
        },
        conversation.last_message_at ?? conversation.created_at,
        index > 1
      )
    }
  }

  // ── A mention, from a note that really exists ─────────────────────────────
  const mention = await prisma.internalNote.findFirst({
    where: { body: { contains: "@Maya" } },
    orderBy: { created_at: "desc" },
    include: { conversation: { select: { uuid: true } } },
  })
  if (mention) {
    const mentioned = (mention.mentioned_user_ids ?? []) as unknown as number[]
    for (const userId of Array.isArray(mentioned) ? mentioned : []) {
      push(
        userId,
        "mention",
        {
          mentioned_by: agents.find((a) => a.id === mention.user_id)?.name ?? "A teammate",
          snippet: mention.body.slice(0, 120),
          url: `/app/inbox/${mention.conversation.uuid}`,
        },
        mention.created_at,
        false
      )
    }
  }

  // ── Support replies ───────────────────────────────────────────────────────
  const staffReplies = await prisma.supportReply.findMany({
    where: { is_staff: true, ticket: { user_id: ownerId } },
    orderBy: { created_at: "desc" },
    take: 3,
    include: { ticket: { select: { id: true, subject: true } } },
  })
  for (const [index, reply] of staffReplies.entries()) {
    push(
      ownerId,
      "support_ticket_reply",
      { name: reply.ticket.subject, url: `/app/support/${reply.ticket.id}` },
      reply.created_at,
      index > 0
    )
  }

  await prisma.notification.createMany({ data: rows })
}

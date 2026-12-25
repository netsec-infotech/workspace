import type { Prisma, PrismaClient } from "@prisma/client"
import { randomUUID } from "crypto"
import { activityAt, fakeId, recentDayOffset, type Rand } from "./support"
import { INBOX_LABELS, SCRIPTS, type Script, type Turn } from "./inbox-scripts"
import type { DemoContact } from "./seed-contacts"
import type { DemoChannels } from "./seed-channels"

/**
 * The inbox: 240 conversations built from the scripts in `inbox-scripts.ts`,
 * every message timed off the script's own gaps, plus labels, internal notes,
 * assignments, canned replies and the activity trail.
 *
 * The derived conversation columns are computed from the messages that were
 * actually written, never guessed:
 *   last_message_at   = the last message's sent_at
 *   last_inbound_at   = the last inbound message's sent_at
 *   first_response_at = the first outbound message after the first inbound
 *   unread_count      = inbound messages after the last outbound
 *   resolved_at       = set only on resolved conversations, after the last message
 * so every SLA and volume figure in Reports → Inbox recomputes to the same
 * numbers from the raw rows.
 */

export interface DemoConversation {
  id: number
  uuid: string
  contactId: number
  channel: string
  status: string
  assignedUserId: number | null
  createdAt: Date
  lastMessageAt: Date
}

const TREATMENTS = [
  ["Swedish Massage", "$95"],
  ["Deep Tissue Massage", "$120"],
  ["Hot Stone Massage", "$140"],
  ["Signature Glow Facial", "$115"],
  ["Anti-Ageing Collagen Facial", "$175"],
  ["Aromatherapy Ritual", "$160"],
] as const

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const
const TIMES = ["10:00 AM", "11:30 AM", "1:00 PM", "2:30 PM", "4:00 PM", "6:15 PM"] as const

const CANNED_REPLIES: { shortcut: string; body: string }[] = [
  {
    shortcut: "/hours",
    body: "We're open Mon–Wed 9am–8pm, Thu–Fri 9am–9pm, Sat 10am–6pm and Sun 10am–4pm (Pacific).",
  },
  {
    shortcut: "/menu",
    body: "Here's our full treatment menu: spagreen.net/menu — massages from $95, facials from $115 and 90-minute rituals from $160.",
  },
  {
    shortcut: "/cancellation",
    body: "We ask for 24 hours' notice to change or cancel. Inside 24 hours we charge 50% of the treatment price, and no-shows are charged in full.",
  },
  {
    shortcut: "/parking",
    body: "There's a garage on the corner of Polk & Sutter — we validate two hours for any treatment of 60 minutes or more.",
  },
  {
    shortcut: "/membership",
    body: "Memberships: Silver $49/mo (10% off), Gold $79/mo (one treatment included, 15% off), Platinum $129/mo (two treatments, 20% off). Pause once a year, cancel with 30 days' notice.",
  },
  {
    shortcut: "/firsttime",
    body: "For a first visit we'd suggest the 60-minute Swedish ($95). Arrive 10 minutes early, you stay draped throughout, and you can adjust the pressure at any point.",
  },
  {
    shortcut: "/giftcard",
    body: "Digital gift cards start at $50 and arrive by email instantly: spagreen.net/gift-cards. They never expire.",
  },
  {
    shortcut: "/prenatal",
    body: "We offer prenatal massage from the second trimester with a certified therapist and a pregnancy bolster. Just let us know at booking.",
  },
]

const NOTE_TEMPLATES: Record<string, string[]> = {
  complaint: [
    "Second wait complaint this month — front desk handover at 5pm keeps slipping. Raising with @Maya Rodríguez.",
    "Comped the next treatment. Guest has been with us 14 months, worth keeping.",
  ],
  escalation_refund: [
    "Duplicate charge confirmed in the terminal log (batch 4471). Refund raised with the payments team, reference RF-88213.",
  ],
  corporate: [
    "Warm lead — 40 seats, ~$4k. Sending the corporate pack, follow up Thursday if no reply.",
  ],
  membership_cancel: ["Saved with a pause instead of a cancel. Flag to re-engage in January."],
  skin_photo: ["Told them to skip retinol 48h before. Noted on their file."],
}

/** Channel mix — WhatsApp dominates, the rest are real but secondary. */
function channelMix(channels: DemoChannels) {
  return [
    ["whatsapp", 52, channels.whatsappAccountId],
    ["instagram", 14, channels.instagramAccountId],
    ["messenger", 10, channels.messengerAccountId],
    ["whatsapp_qr", 10, channels.qrAccountId],
    ["sms", 8, channels.smsAccountId],
    ["email", 6, channels.emailAccountId],
  ] as const
}

function render(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_m, key: string) => vars[key] ?? "")
}

function providerMessageId(channel: string, rand: Rand): string {
  if (channel === "whatsapp" || channel === "whatsapp_qr") {
    return `wamid.${fakeId(rand, 28).toUpperCase()}`
  }
  if (channel === "instagram" || channel === "messenger") return `m_${fakeId(rand, 26)}`
  if (channel === "sms") return `SM${fakeId(rand, 30)}`
  return `<${fakeId(rand, 20)}@spagreen.net>`
}

export async function seedInbox(
  prisma: PrismaClient,
  workspaceId: number,
  agents: { id: number; name: string }[],
  contacts: DemoContact[],
  channels: DemoChannels,
  rand: Rand
): Promise<DemoConversation[]> {
  // ── Labels + canned replies ───────────────────────────────────────────────
  const labelIds: Record<string, number> = {}
  for (const label of INBOX_LABELS) {
    const row = await prisma.inboxLabel.upsert({
      where: { workspace_id_name: { workspace_id: workspaceId, name: label.name } },
      create: { workspace_id: workspaceId, name: label.name, color: label.color },
      update: { color: label.color },
      select: { id: true },
    })
    labelIds[label.name] = row.id
  }
  for (const reply of CANNED_REPLIES) {
    await prisma.inboxCannedReply.upsert({
      where: { workspace_id_shortcut: { workspace_id: workspaceId, shortcut: reply.shortcut } },
      create: { workspace_id: workspaceId, shortcut: reply.shortcut, body: reply.body },
      update: {},
    })
  }

  const existing = await prisma.conversation.count({ where: { workspace_id: workspaceId } })
  if (existing > 0) {
    const rows = await prisma.conversation.findMany({
      where: { workspace_id: workspaceId },
      orderBy: { id: "asc" },
      select: {
        id: true,
        uuid: true,
        contact_id: true,
        status: true,
        assigned_user_id: true,
        created_at: true,
        last_message_at: true,
        channelAccount: { select: { channel: true } },
      },
    })
    return rows.map((r) => ({
      id: r.id,
      uuid: r.uuid,
      contactId: r.contact_id,
      channel: r.channelAccount?.channel ?? "whatsapp",
      status: r.status,
      assignedUserId: r.assigned_user_id,
      createdAt: r.created_at,
      lastMessageAt: r.last_message_at ?? r.created_at,
    }))
  }

  const mix = channelMix(channels)
  const channelPool = mix.flatMap(([name, weight, accountId]) =>
    Array(weight).fill({ name, accountId } as { name: string; accountId: number })
  ) as { name: string; accountId: number }[]

  // Agents that actually work the inbox: everyone but the owner picks up
  // threads, the owner only appears on escalations.
  const inboxAgents = agents.slice(1)
  const out: DemoConversation[] = []

  // 240 threads over the window, weighted to recent days, with the first few
  // deliberately inside the last 72 hours so the inbox opens on live traffic.
  const plan: { script: Script; contact: DemoContact; daysAgo: number }[] = []
  const contactPool = rand.shuffle(contacts)
  for (let i = 0; i < 240; i++) {
    plan.push({
      script: SCRIPTS[i % SCRIPTS.length],
      contact: contactPool[i % contactPool.length],
      daysAgo: i < 16 ? rand.int(0, 3) : recentDayOffset(rand, 118),
    })
  }
  plan.sort((a, b) => b.daysAgo - a.daysAgo)

  for (const { script, contact, daysAgo } of plan) {
    const channel = rand.pick(channelPool)
    const [treatment, price] = rand.pick(TREATMENTS)
    const vars = {
      first: contact.firstName,
      treatment,
      price,
      therapist: rand.pick(["Priya", "Daniel", "Maya", "Lucas"]),
      day: rand.pick(DAYS),
      time: rand.pick(TIMES),
    }

    const openedAt = activityAt(rand, daysAgo)
    const conversation = await prisma.conversation.create({
      data: {
        uuid: randomUUID(),
        workspace_id: workspaceId,
        channel_account_id: channel.accountId,
        contact_id: contact.id,
        external_thread_id:
          channel.name === "instagram" || channel.name === "messenger"
            ? `t_${fakeId(rand, 24)}`
            : null,
        status: "open",
        assigned_to: "bot",
        last_message_at: openedAt,
        created_at: openedAt,
      },
    })

    // ── Messages ────────────────────────────────────────────────────────────
    const agent = rand.pick(inboxAgents)
    let cursor = openedAt
    let firstInboundAt: Date | null = null
    let firstResponseAt: Date | null = null
    let lastInboundAt: Date | null = null
    let handoverAt: Date | null = null
    let sawBotReply = false
    let humanReplied = false
    let trailingInbound = 0

    const rows: Prisma.MessageCreateManyInput[] = []
    for (const turn of script.turns as Turn[]) {
      cursor = new Date(cursor.getTime() + turn.gapMin * 60_000)
      const body = render(turn.body, vars)
      const type = turn.type ?? "text"

      if (turn.dir === "in") {
        firstInboundAt ??= cursor
        lastInboundAt = cursor
        trailingInbound++
        rows.push({
          conversation_id: conversation.id,
          direction: "in",
          channel: channel.name,
          type: type as never,
          body: body || null,
          payload: (turn.payload ?? undefined) as never,
          status: "delivered",
          provider_message_id: providerMessageId(channel.name, rand),
          sent_by: "human",
          sent_at: cursor,
          created_at: cursor,
        })
        continue
      }

      trailingInbound = 0
      const by = turn.by ?? "human"
      if (by === "bot") sawBotReply = true
      if (by === "human") {
        humanReplied = true
        if (sawBotReply && !handoverAt) handoverAt = cursor
      }
      if (firstInboundAt && !firstResponseAt) firstResponseAt = cursor

      // A small slice of outbound traffic genuinely fails at the provider.
      const failed = rand.bool(0.018)
      rows.push({
        conversation_id: conversation.id,
        direction: "out",
        channel: channel.name,
        type: type as never,
        body: body || null,
        payload: (turn.payload ?? undefined) as never,
        status: failed ? "failed" : rand.weighted([["read", 68], ["delivered", 26], ["sent", 6]]),
        provider_message_id: failed ? null : providerMessageId(channel.name, rand),
        error_json: failed
          ? ({ code: 131047, title: "Re-engagement message", details: "Message failed to send because more than 24 hours have passed since the customer last replied." } as never)
          : undefined,
        sent_by: by === "human" ? "human" : by === "bot" ? "bot" : "automation",
        user_id: by === "human" ? agent.id : null,
        sent_at: cursor,
        created_at: cursor,
      })
    }
    await prisma.message.createMany({ data: rows })

    // ── Derived conversation state ──────────────────────────────────────────
    const lastMessageAt = cursor
    let status: "open" | "pending" | "resolved" | "snoozed"
    switch (script.outcome) {
      case "resolved":
        status = daysAgo <= 1 && rand.bool(0.4) ? "open" : "resolved"
        break
      case "waiting_on_guest":
        status = rand.bool(0.25) ? "snoozed" : "pending"
        break
      case "waiting_on_us":
        status = "open"
        break
      default:
        status = rand.bool(0.3) ? "pending" : "open"
    }

    // Escalations land with the owner; everything else with the agent that
    // answered. Bot-only threads stay unassigned until a human touches them.
    const assignedUserId = humanReplied
      ? script.labels.includes("Escalated")
        ? agents[0].id
        : agent.id
      : rand.bool(0.25)
        ? agent.id
        : null

    const resolvedAt =
      status === "resolved"
        ? new Date(lastMessageAt.getTime() + rand.int(2, 90) * 60_000)
        : null

    await prisma.conversation.update({
      where: { id: conversation.id },
      data: {
        status,
        assigned_to: humanReplied ? "human" : "bot",
        assigned_user_id: assignedUserId,
        handover_at: handoverAt,
        first_response_at: firstResponseAt,
        last_inbound_at: lastInboundAt,
        last_message_at: lastMessageAt,
        resolved_at: resolvedAt,
        // Resolved / snoozed threads have been read; anything still live shows
        // the inbound messages nobody has answered yet.
        unread_count: status === "resolved" || status === "snoozed" ? 0 : trailingInbound,
      },
    })

    // ── Labels ──────────────────────────────────────────────────────────────
    await prisma.inboxLabelConversation.createMany({
      data: script.labels
        .filter((name) => labelIds[name])
        .map((name) => ({ label_id: labelIds[name], conversation_id: conversation.id })),
      skipDuplicates: true,
    })

    // ── Activity trail ──────────────────────────────────────────────────────
    const activities: Prisma.ConversationActivityCreateManyInput[] = [
      {
        workspace_id: workspaceId,
        conversation_id: conversation.id,
        type: "created",
        user_id: null,
        meta: { status: "open", channel: channel.name } as never,
        created_at: openedAt,
      },
    ]
    for (const name of script.labels) {
      if (!labelIds[name]) continue
      activities.push({
        workspace_id: workspaceId,
        conversation_id: conversation.id,
        type: "label_added",
        user_id: assignedUserId,
        meta: { label_id: labelIds[name], label: name } as never,
        created_at: new Date(openedAt.getTime() + 60_000),
      })
    }
    if (handoverAt) {
      activities.push({
        workspace_id: workspaceId,
        conversation_id: conversation.id,
        type: "handover",
        user_id: null,
        meta: { from: "bot", to: "human" } as never,
        created_at: handoverAt,
      })
    }
    if (assignedUserId) {
      const assignedAt = firstResponseAt ?? openedAt
      activities.push({
        workspace_id: workspaceId,
        conversation_id: conversation.id,
        type: "assigned",
        user_id: assignedUserId,
        meta: {
          from_id: null,
          from_name: null,
          to_id: assignedUserId,
          to_name: agents.find((a) => a.id === assignedUserId)?.name ?? null,
        } as never,
        created_at: assignedAt,
      })
      await prisma.inboxAssignment.createMany({
        data: [
          {
            conversation_id: conversation.id,
            user_id: assignedUserId,
            assigned_at: assignedAt,
            assigned_by: agents[0].id,
          },
        ],
        skipDuplicates: true,
      })
    }
    if (status !== "open") {
      activities.push({
        workspace_id: workspaceId,
        conversation_id: conversation.id,
        type: "status_changed",
        user_id: assignedUserId,
        meta: { from: "open", to: status } as never,
        created_at: resolvedAt ?? lastMessageAt,
      })
    }
    await prisma.conversationActivity.createMany({ data: activities })

    // ── Internal notes ──────────────────────────────────────────────────────
    const notes = NOTE_TEMPLATES[script.key]
    if (notes && assignedUserId) {
      for (const [i, body] of notes.entries()) {
        await prisma.internalNote.create({
          data: {
            conversation_id: conversation.id,
            user_id: assignedUserId,
            body,
            mentioned_user_ids: body.includes("@Maya") ? [agents[1].id] : undefined,
            created_at: new Date(lastMessageAt.getTime() + (i + 1) * 4 * 60_000),
          },
        })
      }
    } else if (rand.bool(0.12) && assignedUserId) {
      await prisma.inboxNote.create({
        data: {
          conversation_id: conversation.id,
          user_id: assignedUserId,
          body: rand.pick([
            "Prefers afternoon slots — don't offer before 1pm.",
            "Regular. Always books with the same therapist.",
            "Asked us not to send marketing messages.",
            "Wants the quiet room, not the suite by the corridor.",
          ]),
          created_at: new Date(lastMessageAt.getTime() + 6 * 60_000),
        },
      })
    }

    out.push({
      id: conversation.id,
      uuid: conversation.uuid,
      contactId: contact.id,
      channel: channel.name,
      status,
      assignedUserId,
      createdAt: openedAt,
      lastMessageAt,
    })
  }

  return out
}

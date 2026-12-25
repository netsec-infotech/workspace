import type { PrismaClient } from "@prisma/client"
import { dayAt, type Rand } from "./support"

/**
 * Support tickets between the demo tenant and the platform operator, in every
 * status the queue can hold. Replies alternate between the client and staff so
 * both sides of a thread render.
 */

interface TicketSpec {
  subject: string
  message: string
  status: "open" | "pending" | "resolved" | "closed"
  priority: "low" | "normal" | "high" | "urgent"
  daysAgo: number
  replies: { staff: boolean; author: string; message: string; hoursAfter: number }[]
}

const TICKETS: TicketSpec[] = [
  {
    subject: "Template rejected: flash_sale_48h",
    message:
      "Meta rejected our flash_sale_48h template and the reason field just says \"misleading urgency\". Is it the header? We've resubmitted twice and it fails within minutes.",
    status: "resolved",
    priority: "high",
    daysAgo: 19,
    replies: [
      {
        staff: true,
        author: "Erik Lindqvist",
        message:
          "It's the header — \"LAST CHANCE — 48 HOURS ONLY\" in caps trips Meta's urgency check. Move the deadline into the body as plain text (\"Ends midnight Sunday\") and drop the caps. That template passed for three other tenants this week.",
        hoursAfter: 2,
      },
      {
        staff: false,
        author: "Amara Whitfield",
        message: "Resubmitted without the caps header and it was approved in four minutes. Thank you.",
        hoursAfter: 21,
      },
      {
        staff: true,
        author: "Erik Lindqvist",
        message: "Glad that did it. Marking this resolved — reopen any time if it bounces again.",
        hoursAfter: 22,
      },
    ],
  },
  {
    subject: "Duplicate charge on the September invoice",
    message:
      "We were charged $49 twice on 22 September — invoice in_8841 and in_8842. The second one has no matching subscription period. Can you refund it?",
    status: "pending",
    priority: "urgent",
    daysAgo: 4,
    replies: [
      {
        staff: true,
        author: "Noor Haddad",
        message:
          "Confirmed — the second charge came from a retry after a gateway timeout, so it's on us. The refund is raised with Stripe (ref RF-88213) and takes 3-5 working days. I'll close this once it lands.",
        hoursAfter: 3,
      },
    ],
  },
  {
    subject: "Can we route Instagram DMs to a different agent?",
    message:
      "Right now everything lands in one queue. We'd like Instagram to go to Priya and WhatsApp to Daniel. Is there a rule for that, or do we need an automation?",
    status: "open",
    priority: "normal",
    daysAgo: 1,
    replies: [],
  },
  {
    subject: "Webhook deliveries failing with 502",
    message:
      "Our contact.created webhook has been returning 502 since Tuesday. Our endpoint is up — is something changed on your side?",
    status: "closed",
    priority: "normal",
    daysAgo: 41,
    replies: [
      {
        staff: true,
        author: "Erik Lindqvist",
        message:
          "Your endpoint is behind Cloudflare and our delivery IPs were being challenged. Allow-list 198.51.100.0/24 and retries should go through.",
        hoursAfter: 5,
      },
      {
        staff: false,
        author: "Amara Whitfield",
        message: "That was it — all queued deliveries drained after the allow-list. Closing.",
        hoursAfter: 27,
      },
    ],
  },
  {
    subject: "Feature request: per-therapist availability in the booking flow",
    message:
      "The booking automation offers slots, but not by therapist. Guests keep asking for a specific person. Any plans?",
    status: "open",
    priority: "low",
    daysAgo: 27,
    replies: [
      {
        staff: true,
        author: "Noor Haddad",
        message:
          "It's on the roadmap for the next quarter. In the meantime a condition node on {{contact.custom.preferred_therapist}} gets most of the way there — happy to sketch the flow if useful.",
        hoursAfter: 30,
      },
    ],
  },
]

export async function seedSupport(
  prisma: PrismaClient,
  ownerId: number,
  ownerName: string,
  ownerEmail: string,
  rand: Rand
): Promise<void> {
  if ((await prisma.supportTicket.count({ where: { user_id: ownerId } })) > 0) return

  for (const spec of TICKETS) {
    const openedAt = dayAt(spec.daysAgo, rand.int(9, 17), rand.int(0, 59))
    const ticket = await prisma.supportTicket.create({
      data: {
        user_id: ownerId,
        name: ownerName,
        email: ownerEmail,
        subject: spec.subject,
        message: spec.message,
        status: spec.status,
        priority: spec.priority,
        created_at: openedAt,
      },
      select: { id: true },
    })

    for (const reply of spec.replies) {
      await prisma.supportReply.create({
        data: {
          ticket_id: ticket.id,
          user_id: reply.staff ? null : ownerId,
          author_name: reply.author,
          is_staff: reply.staff,
          message: reply.message,
          created_at: new Date(openedAt.getTime() + reply.hoursAfter * 3600_000),
        },
      })
    }
  }
}

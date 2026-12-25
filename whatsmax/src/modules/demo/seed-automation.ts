import type { Prisma, PrismaClient } from "@prisma/client"
import { randomUUID } from "crypto"
import { encrypt } from "../../lib/crypto"
import { activityAt, dayStart, fakeId, fakeToken, recentDayOffset, type Rand } from "./support"
import type { DemoContact } from "./seed-contacts"

/**
 * Seven automations with graphs the builder can open and the engine could run,
 * plus the run history and webhook deliveries behind them.
 *
 * Node `config` keys are the ones `node-executors.ts` actually reads (body,
 * amount/unit, field/operator/value, tag, buttons, …), so "Test" on the canvas
 * walks the same path a real run would. `run_count` on each automation equals
 * the number of AutomationRun rows written for it.
 */

const X = 260
const Y0 = 40
const GAP = 120
const pos = (row: number, col = 0) => ({ x: X + col * 320, y: Y0 + row * GAP })

type Node = { id: string; type: string; position: { x: number; y: number }; config: Record<string, unknown> }
type Edge = { id: string; from: string; to: string; branch?: string | null }

interface AutomationSpec {
  name: string
  status: "active" | "paused" | "draft"
  triggerType: string
  triggerConfig?: Record<string, unknown>
  createdDaysAgo: number
  /** Runs to generate over the window. */
  runs: number
  /** Share of runs that end in `failed`. */
  failureRate: number
  nodes: Node[]
  edges: Edge[]
}

const SPECS: AutomationSpec[] = [
  {
    name: "Welcome new WhatsApp guests",
    status: "active",
    triggerType: "contact_created",
    createdDaysAgo: 112,
    runs: 96,
    failureRate: 0.03,
    nodes: [
      { id: "trigger-1", type: "trigger", position: pos(0), config: {} },
      {
        id: "send_whatsapp-1",
        type: "send_whatsapp",
        position: pos(1),
        config: {
          channel: "whatsapp",
          body: "Hi {{contact.first_name}}, welcome to SpaGreen 🌿 I'm Aria. Ask me anything about treatments, prices or booking — or say BOOK and I'll find you a slot.",
        },
      },
      { id: "wait-1", type: "wait", position: pos(2), config: { amount: 1, unit: "days" } },
      {
        id: "condition-1",
        type: "condition",
        position: pos(3),
        config: { field: "contact.tag", operator: "not_exists", value: "Booked" },
      },
      {
        id: "send_whatsapp-2",
        type: "send_whatsapp",
        position: pos(4),
        config: {
          channel: "whatsapp",
          body: "Still thinking it over, {{contact.first_name}}? First-time guests get 15% off any 60-minute treatment this month. Reply BOOK and I'll hold a slot.",
        },
      },
      { id: "add_tag-1", type: "add_tag", position: pos(4, 1), config: { tag: "Newsletter" } },
      { id: "end-1", type: "end", position: pos(5), config: {} },
    ],
    edges: [
      { id: "e1", from: "trigger-1", to: "send_whatsapp-1" },
      { id: "e2", from: "send_whatsapp-1", to: "wait-1" },
      { id: "e3", from: "wait-1", to: "condition-1" },
      { id: "e4", from: "condition-1", to: "send_whatsapp-2", branch: "true" },
      { id: "e5", from: "condition-1", to: "add_tag-1", branch: "false" },
      { id: "e6", from: "send_whatsapp-2", to: "end-1" },
    ],
  },
  {
    name: "Abandoned cart recovery",
    status: "active",
    triggerType: "cart_abandoned",
    createdDaysAgo: 68,
    runs: 34,
    failureRate: 0.09,
    nodes: [
      { id: "trigger-1", type: "trigger", position: pos(0), config: {} },
      { id: "wait-1", type: "wait", position: pos(1), config: { amount: 1, unit: "hours" } },
      {
        id: "send_template-1",
        type: "send_template",
        position: pos(2),
        config: {
          template_ref: "abandoned_cart_recovery",
          language: "en",
          variables: ["{{context.cart_first_item}}", "{{contact.first_name}}"],
        },
      },
      { id: "wait-2", type: "wait", position: pos(3), config: { amount: 1, unit: "days" } },
      {
        id: "condition-1",
        type: "condition",
        position: pos(4),
        config: { field: "context.recovered", operator: "not_exists" },
      },
      {
        id: "quick_replies-1",
        type: "quick_replies",
        position: pos(5),
        config: {
          body: "Last nudge, {{contact.first_name}} — here's 10% off to finish your order. Want the code?",
          buttons: ["Yes please", "No thanks"],
        },
      },
      { id: "end-1", type: "end", position: pos(6), config: {} },
    ],
    edges: [
      { id: "e1", from: "trigger-1", to: "wait-1" },
      { id: "e2", from: "wait-1", to: "send_template-1" },
      { id: "e3", from: "send_template-1", to: "wait-2" },
      { id: "e4", from: "wait-2", to: "condition-1" },
      { id: "e5", from: "condition-1", to: "quick_replies-1", branch: "true" },
      { id: "e6", from: "condition-1", to: "end-1", branch: "false" },
      { id: "e7", from: "quick_replies-1", to: "end-1" },
    ],
  },
  {
    name: "Pricing keyword → menu",
    status: "active",
    triggerType: "keyword",
    triggerConfig: { keywords: ["price", "prices", "how much", "cost", "menu"] },
    createdDaysAgo: 91,
    runs: 148,
    failureRate: 0.02,
    nodes: [
      { id: "trigger-1", type: "trigger", position: pos(0), config: {} },
      {
        id: "list_message-1",
        type: "list_message",
        position: pos(1),
        config: {
          body: "Here's what we offer, {{contact.first_name}} — pick one to see times.",
          button_label: "See treatments",
          section_title: "Most booked",
          rows: [
            { id: "swedish", title: "Swedish Massage", description: "60 min · $95" },
            { id: "deep", title: "Deep Tissue", description: "60 min · $120" },
            { id: "stone", title: "Hot Stone", description: "75 min · $140" },
            { id: "glow", title: "Signature Glow Facial", description: "60 min · $115" },
          ],
        },
      },
      { id: "add_tag-1", type: "add_tag", position: pos(2), config: { tag: "Newsletter" } },
      { id: "end-1", type: "end", position: pos(3), config: {} },
    ],
    edges: [
      { id: "e1", from: "trigger-1", to: "list_message-1" },
      { id: "e2", from: "list_message-1", to: "add_tag-1" },
      { id: "e3", from: "add_tag-1", to: "end-1" },
    ],
  },
  {
    name: "Order placed → thank you & review",
    status: "active",
    triggerType: "order_placed",
    createdDaysAgo: 63,
    runs: 118,
    failureRate: 0.04,
    nodes: [
      { id: "trigger-1", type: "trigger", position: pos(0), config: {} },
      {
        id: "send_whatsapp-1",
        type: "send_whatsapp",
        position: pos(1),
        config: {
          channel: "whatsapp",
          body: "Thanks {{contact.first_name}}! Order {{context.order_number}} is confirmed — {{context.order_total}}. We'll message you the moment it ships 📦",
        },
      },
      { id: "wait-1", type: "wait", position: pos(2), config: { amount: 5, unit: "days" } },
      {
        id: "ask_question-1",
        type: "ask_question",
        position: pos(3),
        config: {
          body: "How did you get on with your order, {{contact.first_name}}? Reply 1-5 — 5 being wonderful.",
          save_to: "csat_score",
        },
      },
      {
        id: "condition-1",
        type: "condition",
        position: pos(4),
        config: { field: "context.csat_score", operator: "lt", value: "4" },
      },
      { id: "assign_agent-1", type: "assign_agent", position: pos(5), config: {} },
      { id: "add_tag-1", type: "add_tag", position: pos(5, 1), config: { tag: "VIP" } },
      { id: "end-1", type: "end", position: pos(6), config: {} },
    ],
    edges: [
      { id: "e1", from: "trigger-1", to: "send_whatsapp-1" },
      { id: "e2", from: "send_whatsapp-1", to: "wait-1" },
      { id: "e3", from: "wait-1", to: "ask_question-1" },
      { id: "e4", from: "ask_question-1", to: "condition-1" },
      { id: "e5", from: "condition-1", to: "assign_agent-1", branch: "true" },
      { id: "e6", from: "condition-1", to: "add_tag-1", branch: "false" },
      { id: "e7", from: "assign_agent-1", to: "end-1" },
    ],
  },
  {
    name: "Lead qualified → outreach",
    status: "active",
    triggerType: "lead_qualified",
    createdDaysAgo: 44,
    runs: 41,
    failureRate: 0.07,
    nodes: [
      { id: "trigger-1", type: "trigger", position: pos(0), config: {} },
      { id: "assign_agent-1", type: "assign_agent", position: pos(1), config: {} },
      {
        id: "send_email-1",
        type: "send_email",
        position: pos(2),
        config: {
          subject: "Partnering with SpaGreen Wellness",
          body: "Hi {{contact.first_name}},\n\nWe send around 40 guests a month to partner studios near Sutter Street and wondered whether a referral partnership would be useful to you.\n\nHappy to send the one-pager if it's of interest.\n\n— Maya, SpaGreen Wellness",
        },
      },
      { id: "wait-1", type: "wait", position: pos(3), config: { amount: 3, unit: "days" } },
      {
        id: "condition-1",
        type: "condition",
        position: pos(4),
        config: { field: "context.replied", operator: "not_exists" },
      },
      {
        id: "send_whatsapp-1",
        type: "send_whatsapp",
        position: pos(5),
        config: {
          channel: "whatsapp",
          body: "Hi {{contact.first_name}} — Maya from SpaGreen. I emailed about a referral partnership earlier this week; worth a 10-minute call?",
        },
      },
      { id: "end-1", type: "end", position: pos(6), config: {} },
    ],
    edges: [
      { id: "e1", from: "trigger-1", to: "assign_agent-1" },
      { id: "e2", from: "assign_agent-1", to: "send_email-1" },
      { id: "e3", from: "send_email-1", to: "wait-1" },
      { id: "e4", from: "wait-1", to: "condition-1" },
      { id: "e5", from: "condition-1", to: "send_whatsapp-1", branch: "true" },
      { id: "e6", from: "condition-1", to: "end-1", branch: "false" },
      { id: "e7", from: "send_whatsapp-1", to: "end-1" },
    ],
  },
  {
    name: "Shopify orders → WhatsApp updates",
    status: "active",
    triggerType: "webhook",
    createdDaysAgo: 29,
    runs: 62,
    failureRate: 0.06,
    nodes: [
      { id: "trigger-1", type: "trigger", position: pos(0), config: {} },
      {
        id: "condition-1",
        type: "condition",
        position: pos(1),
        config: {
          match: "all",
          conditions: [
            { field: "context.payload.financial_status", operator: "equals", value: "paid" },
            { field: "contact.phone", operator: "exists" },
          ],
        },
      },
      {
        id: "send_whatsapp-1",
        type: "send_whatsapp",
        position: pos(2),
        config: {
          channel: "whatsapp",
          body: "Payment received for order {{context.payload.name}} — thank you {{contact.first_name}}! We'll pack it today.",
        },
      },
      {
        id: "google_sheets-1",
        type: "google_sheets",
        position: pos(3),
        config: {
          spreadsheet_id: "1SpaGreenOrdersDemoSheetId",
          worksheet: "Orders",
          values: ["{{context.payload.name}}", "{{contact.email}}", "{{context.payload.total_price}}"],
        },
      },
      { id: "end-1", type: "end", position: pos(4), config: {} },
    ],
    edges: [
      { id: "e1", from: "trigger-1", to: "condition-1" },
      { id: "e2", from: "condition-1", to: "send_whatsapp-1", branch: "true" },
      { id: "e3", from: "condition-1", to: "end-1", branch: "false" },
      { id: "e4", from: "send_whatsapp-1", to: "google_sheets-1" },
      { id: "e5", from: "google_sheets-1", to: "end-1" },
    ],
  },
  {
    name: "Win back lapsed members",
    status: "paused",
    triggerType: "tag_added",
    triggerConfig: { tag: "Lapsed" },
    createdDaysAgo: 21,
    runs: 12,
    failureRate: 0.17,
    nodes: [
      { id: "trigger-1", type: "trigger", position: pos(0), config: {} },
      {
        id: "send_whatsapp-1",
        type: "send_whatsapp",
        position: pos(1),
        config: {
          channel: "whatsapp",
          body: "We've missed you, {{contact.first_name}} 🌿 Here's 25% off any treatment booked this month — just reply BOOK.",
        },
      },
      { id: "end-1", type: "end", position: pos(2), config: {} },
    ],
    edges: [
      { id: "e1", from: "trigger-1", to: "send_whatsapp-1" },
      { id: "e2", from: "send_whatsapp-1", to: "end-1" },
    ],
  },
  {
    name: "Birthday treat (draft)",
    status: "draft",
    triggerType: "contact_created",
    createdDaysAgo: 4,
    runs: 0,
    failureRate: 0,
    nodes: [
      { id: "trigger-1", type: "trigger", position: pos(0), config: {} },
      {
        id: "send_whatsapp-1",
        type: "send_whatsapp",
        position: pos(1),
        config: { channel: "whatsapp", body: "Happy birthday {{contact.first_name}}! 🎂" },
      },
    ],
    edges: [{ id: "e1", from: "trigger-1", to: "send_whatsapp-1" }],
  },
]

const RUN_ERRORS = [
  "WhatsApp send failed: (#131047) Re-engagement message — more than 24 hours since the customer last replied.",
  "Contact has no phone number on file.",
  "Webhook POST https://hooks.spagreen.net/crm timed out after 10000ms.",
  "Google Sheets append failed: 403 The caller does not have permission.",
]

export async function seedAutomations(
  prisma: PrismaClient,
  workspaceId: number,
  contacts: DemoContact[],
  rand: Rand
): Promise<void> {
  if ((await prisma.automation.count({ where: { workspace_id: workspaceId } })) > 0) return

  for (const spec of SPECS) {
    const isWebhook = spec.triggerType === "webhook"
    const triggerConfig: Record<string, unknown> = { ...(spec.triggerConfig ?? {}) }
    if (isWebhook) {
      triggerConfig.webhook = {
        platform: "shopify",
        secret: encrypt(`shpss_${fakeId(rand, 32)}`),
        require_signature: true,
        signature_header: "x-shopify-hmac-sha256",
        signature_encoding: "base64",
        event_header: "x-shopify-topic",
        event_path: null,
        events: ["orders/create", "orders/paid"],
        mapping: {
          email: "email",
          phone: "phone",
          first_name: "customer.first_name",
          last_name: "customer.last_name",
        },
        create_contact: true,
      }
    }

    const automation = await prisma.automation.create({
      data: {
        uuid: randomUUID(),
        workspace_id: workspaceId,
        name: spec.name,
        status: spec.status,
        trigger_type: spec.triggerType,
        trigger_config: Object.keys(triggerConfig).length
          ? (triggerConfig as Prisma.InputJsonValue)
          : undefined,
        trigger_token: isWebhook ? fakeToken(rand, 48) : null,
        nodes: spec.nodes as unknown as Prisma.InputJsonValue,
        edges: spec.edges as unknown as Prisma.InputJsonValue,
        run_count: 0,
        created_at: dayStart(spec.createdDaysAgo),
      },
    })

    // ── Runs + per-node logs ────────────────────────────────────────────────
    const actionNodes = spec.nodes.filter((n) => n.type !== "trigger")
    let written = 0
    for (let i = 0; i < spec.runs; i++) {
      const contact = rand.pick(contacts)
      const startedAt = activityAt(rand, recentDayOffset(rand, Math.min(spec.createdDaysAgo, 118)))
      const failed = rand.next() < spec.failureRate
      // A handful of live runs are parked on a wait node right now.
      const waiting = !failed && i % 23 === 7 && spec.nodes.some((n) => n.type === "wait")

      const logs: Prisma.AutomationRunLogCreateManyInput[] = []
      let cursor = startedAt
      let failedAt: Date | null = null
      const walked = failed
        ? actionNodes.slice(0, rand.int(1, actionNodes.length))
        : waiting
          ? actionNodes.slice(0, actionNodes.findIndex((n) => n.type === "wait") + 1)
          : actionNodes

      for (const [index, node] of walked.entries()) {
        cursor = new Date(cursor.getTime() + rand.int(200, 2600))
        const isLast = index === walked.length - 1
        const result: "ok" | "skipped" | "error" =
          failed && isLast ? "error" : node.type === "condition" && rand.bool(0.25) ? "skipped" : "ok"
        if (result === "error") failedAt = cursor
        logs.push({
          run_id: 0, // replaced below
          node_id: node.id,
          node_type: node.type,
          result,
          message:
            result === "error"
              ? rand.pick(RUN_ERRORS)
              : node.type === "condition"
                ? `Condition: ${String(node.config.field ?? "context")} → ${result === "skipped" ? "false" : "true"}`
                : node.type === "wait"
                  ? `Waiting ${String(node.config.amount)} ${String(node.config.unit)}.`
                  : `Executed ${node.type}.`,
          created_at: cursor,
        })
      }

      const status = failed ? "failed" : waiting ? "waiting" : "completed"
      const run = await prisma.automationRun.create({
        data: {
          automation_id: automation.id,
          contact_id: contact.id,
          status,
          context: {
            contact_id: contact.id,
            contact_name: `${contact.firstName} ${contact.lastName}`,
            trigger: spec.triggerType,
          } as Prisma.InputJsonValue,
          current_node_id: status === "completed" ? null : walked[walked.length - 1]?.id ?? null,
          resume_node_id: waiting ? (walked[walked.length - 1]?.id ?? null) : null,
          error: failed ? logs[logs.length - 1]?.message ?? null : null,
          started_at: startedAt,
          completed_at: status === "completed" ? cursor : failedAt,
          created_at: startedAt,
        },
        select: { id: true },
      })
      await prisma.automationRunLog.createMany({
        data: logs.map((l) => ({ ...l, run_id: run.id })),
      })
      written++
    }

    // run_count is the counter the engine increments — keep it equal to the
    // rows that exist, or the automations list lies about its own history.
    await prisma.automation.update({
      where: { id: automation.id },
      data: { run_count: written },
    })

    if (isWebhook) await seedWebhookDeliveries(prisma, automation.id, workspaceId, contacts, rand)
  }
}

/** Inbound hits on the public webhook URL, including the ones that bounced. */
async function seedWebhookDeliveries(
  prisma: PrismaClient,
  automationId: number,
  workspaceId: number,
  contacts: DemoContact[],
  rand: Rand
): Promise<void> {
  const rows: Prisma.AutomationWebhookDeliveryCreateManyInput[] = []
  const outcomes = [
    ["accepted", 74],
    ["ignored", 12],
    ["duplicate", 6],
    ["unauthorized", 4],
    ["invalid", 4],
  ] as const

  for (let i = 0; i < 78; i++) {
    const contact = rand.pick(contacts)
    const status = rand.weighted(outcomes)
    const event = rand.weighted([
      ["orders/create", 6],
      ["orders/paid", 5],
      ["orders/fulfilled", 3],
      ["customers/create", 2],
      ["checkouts/create", 2],
    ] as const)
    const at = activityAt(rand, recentDayOffset(rand, 29))
    const orderNumber = 1041 + i
    rows.push({
      automation_id: automationId,
      workspace_id: workspaceId,
      platform: "shopify",
      event,
      status,
      error:
        status === "unauthorized"
          ? "HMAC signature did not match the configured secret."
          : status === "invalid"
            ? "Body was not valid JSON (Content-Type: application/x-www-form-urlencoded)."
            : status === "ignored"
              ? `Topic "${event}" is not in the automation's event filter.`
              : status === "duplicate"
                ? "Already processed (x-shopify-webhook-id seen within the idempotency window)."
                : null,
      payload:
        status === "invalid"
          ? ({ raw: "order=1041&email=..." } as never)
          : ({
              id: 5200000000000 + i,
              name: `#${orderNumber}`,
              email: contact.email,
              phone: contact.phone,
              financial_status: "paid",
              total_price: (rand.int(1800, 32000) / 100).toFixed(2),
              customer: { first_name: contact.firstName, last_name: contact.lastName },
            } as never),
      headers: {
        "x-shopify-topic": event,
        "x-shopify-webhook-id": `wh_${fakeId(rand, 20)}`,
        "x-shopify-hmac-sha256": `${fakeId(rand, 40)}=`,
      } as never,
      contact_id: status === "accepted" ? contact.id : null,
      source_ip: `23.227.${rand.int(32, 63)}.${rand.int(1, 254)}`,
      created_at: at,
    })
  }
  await prisma.automationWebhookDelivery.createMany({ data: rows })
}

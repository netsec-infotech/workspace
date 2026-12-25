import type { Automation, Contact, Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { dispatch, QUEUES } from "@/lib/queue"
import { env } from "@/lib/env"
import { notifyUsers } from "@/lib/notifications"
import { contactIdFrom, normalizeEventPayload } from "../event-payload"
import { isWebhookTrigger, normalizeTriggerType, triggerTypeVariants } from "../trigger-types"
import { escapeHtml } from "./email-layout"
import {
  executeNode,
  acquireLock,
  triggerForContact as guardedTriggerForContact,
  triggerWithoutContact,
  evaluateCondition,
  renderTokens,
  edgeSource,
  edgeTarget,
  edgeHandle,
  toList,
  parseRows,
  parseSteps,
  type ExecRun,
  type NodeResult,
  type RawEdge,
} from "./node-executors"

/**
 * Automation execution engine — the Next.js port of AutomationEngine's graph
 * walker (app/Modules/Automation/Services/AutomationEngine.php).
 *
 *   executeRun(runId)                 → walk the node graph for one run
 *   triggerAutomationsForEvent(e, p)  → fan a domain event out to matching
 *                                        workspace automations (create + enqueue runs)
 *   resumeAwaitingReplies(...)        → wake runs parked on an ask-question node
 *   testRun(automation, nodes, edges) → dry-run trace for the builder (no side effects)
 *
 * The graph accepts BOTH the builder's stored shape ({id,type,config} nodes,
 * {from,to,branch} edges) and the AI generator's shape ({id,type,data},
 * {source,target,sourceHandle}) — see the node/edge accessors below.
 */

type Ctx = Record<string, unknown>

// ─── Node / edge accessors (shape-tolerant) ─────────────────────────────────

interface RawNode {
  id?: string
  type?: string
  config?: Record<string, unknown>
  data?: Record<string, unknown>
}

function nodeId(n: RawNode): string {
  return String(n.id ?? "")
}
/**
 * Laravel-builder nodes carry the real step type in data.nodeType (`type` is the
 * React Flow renderer name); port / seeded / generated nodes carry it in `type`.
 * Mirrors AutomationEngine::nodeType.
 */
function nodeType(n: RawNode): string {
  const dataType = n.data && typeof n.data === "object" ? (n.data as Ctx).nodeType : undefined
  const type = typeof dataType === "string" && dataType !== "" ? dataType : n.type
  return typeof type === "string" && type !== "" ? type : "unknown"
}
/** Mirrors AutomationEngine::isTriggerNode — accept every stored trigger shape. */
function isTriggerNode(n: RawNode): boolean {
  const data = n.data && typeof n.data === "object" ? (n.data as Ctx) : {}
  return n.type === "trigger" || n.type === "triggerNode" || nodeType(n) === "trigger" || "triggerType" in data
}
function nodeData(n: RawNode): Ctx {
  const cfg = n.config ?? n.data
  return cfg && typeof cfg === "object" ? (cfg as Ctx) : {}
}

function asNodes(value: unknown): RawNode[] {
  return Array.isArray(value) ? (value as RawNode[]) : []
}
function asEdges(value: unknown): RawEdge[] {
  return Array.isArray(value) ? (value as RawEdge[]) : []
}

function logResult(status?: string): "ok" | "skipped" | "error" {
  if (status === "error") return "error"
  if (status === "skipped") return "skipped"
  return "ok"
}

// ─── executeRun ─────────────────────────────────────────────────────────────

const MAX_STEPS = 100
const TERMINAL_STATUSES: string[] = ["cancelled", "failed", "completed"]

/**
 * Queue entrypoint for the "execute" job — the port of ExecuteAutomationRunJob.
 * A crash outside a node executor (DB error, malformed graph, …) marks the run
 * failed with the reason and raises the `automation_failed` notification. The
 * error is re-thrown so the job lands in the failed-jobs list, but the queue's
 * retries are harmless: a failed run is terminal and is never walked again, so
 * no message is re-sent from the trigger.
 */
export async function executeRunJob(runId: number): Promise<void> {
  try {
    await executeRun(runId)
  } catch (e) {
    const message = (e as Error)?.message || "Automation run crashed."
    try {
      await failRun(runId, message)
    } catch (inner) {
      console.error(`[automation] could not mark run ${runId} failed:`, (inner as Error).message)
    }
    // AutomationFailed::dispatch($run, $e->getMessage())
    await notifyAutomationFailed(runId, message)
    throw e
  }
}

/**
 * Port of the AutomationFailed event → SendAutomationFailedNotification:
 * every member of the workspace gets a database + broadcast notification and a
 * mail (each gated by their `automation_failed` preference), at most once per
 * run per 5 minutes. Never throws.
 */
export async function notifyAutomationFailed(runId: number, errorMessage: string): Promise<void> {
  try {
    const token = await acquireLock(`notif_automation_failed:${runId}`, 300)
    if (!token) return

    const run = await prisma.automationRun.findUnique({
      where: { id: runId },
      include: { automation: { select: { name: true, uuid: true, workspace_id: true } } },
    })
    const workspaceId = run?.automation?.workspace_id
    if (!run || !workspaceId) return

    const recipients = await prisma.user.findMany({
      where: { workspace_id: workspaceId },
      select: { id: true },
    })
    if (recipients.length === 0) return

    const name = run.automation.name ?? "Unknown"
    const url = `/app/automations/${run.automation.uuid}/runs`
    await notifyUsers(
      recipients.map((u) => u.id),
      "automation_failed",
      {
        type: "automation_failed",
        run_id: run.id,
        automation: name,
        error: errorMessage,
        title: "Automation failed",
        message: `"${name}" — ${errorMessage}`,
        url,
      },
      {
        mail: {
          subject: `Automation "${name}" failed`,
          html:
            `<p>An automation run failed with the following error:</p>` +
            `<p>${escapeHtml(errorMessage)}</p>` +
            `<p><a href="${escapeHtml(env.appUrl.replace(/\/$/, "") + url)}">View runs</a></p>`,
        },
        push: true,
      }
    )
  } catch (e) {
    console.error("[automation] automation_failed notification failed:", (e as Error).message)
  }
}

/** Walk the automation graph for a single run. Mirrors AutomationEngine::executeRun. */
export async function executeRun(runId: number): Promise<void> {
  const run = await prisma.automationRun.findUnique({
    where: { id: runId },
    include: { automation: true },
  })
  if (!run || !run.automation) return
  // A finished run must never execute again — e.g. a delayed wake-up job for a
  // run that was completed or cancelled while it sat in the queue, or a queue
  // retry of a run that already failed (mirrors ExecuteAutomationRunJob guard).
  if (TERMINAL_STATUSES.includes(run.status)) return

  const automation = run.automation
  const nodes = asNodes(automation.nodes)
  const edges = asEdges(automation.edges)
  let context: Ctx = (run.context as Ctx) ?? {}

  await prisma.automationRun.update({ where: { id: run.id }, data: { status: "running" } })

  const exec: ExecRun = {
    id: run.id,
    contactId: run.contact_id,
    workspaceId: automation.workspace_id,
    automationId: automation.id,
    automationUuid: automation.uuid,
    automationName: automation.name,
    edges,
    currentNodeId: null,
  }

  // Resume after a wait / ask-question, or start from the node after the trigger.
  let currentId: string | null
  if (run.resume_node_id) {
    currentId = run.resume_node_id
    await prisma.automationRun.update({ where: { id: run.id }, data: { resume_node_id: null } })
  } else {
    const triggerNode = nodes.find(isTriggerNode)
    if (!triggerNode) {
      await failRun(run.id, "No trigger node.")
      return
    }
    const firstEdge = edges.find((e) => edgeSource(e) === nodeId(triggerNode))
    currentId = firstEdge ? edgeTarget(firstEdge) : null
  }

  const visited = new Set<string>()
  let steps = MAX_STEPS

  while (currentId && steps-- > 0) {
    if (visited.has(currentId)) break // cycle guard
    visited.add(currentId)

    const node = nodes.find((n) => nodeId(n) === currentId)
    if (!node) break

    exec.currentNodeId = currentId
    await prisma.automationRun.update({ where: { id: run.id }, data: { current_node_id: currentId } })

    const type = nodeType(node)
    const data = nodeData(node)
    const result: NodeResult = await executeNode(type, data, exec, context)

    context = { ...context, ...(result.context_update ?? {}) }
    await prisma.automationRun.update({
      where: { id: run.id },
      data: { context: context as Prisma.InputJsonValue },
    })

    await prisma.automationRunLog.create({
      data: {
        run_id: run.id,
        node_id: currentId,
        node_type: type,
        result: logResult(result.status),
        message: result.message ?? null,
        output: (result.output ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    })

    if (result.status === "error") {
      await failRun(run.id, result.message ?? "Node failed.")
      return
    }
    // Wait / ask-question suspend the run; a wake-up job resumes from resume_node_id.
    if (result.status === "waiting") return
    // An explicit "end" node terminates the run even if edges continue past it.
    if (type === "end") break

    const branch = result.branch ?? null
    const nextEdge = edges.find(
      (e) => edgeSource(e) === currentId && (branch === null || edgeHandle(e) === branch)
    )
    currentId = nextEdge ? edgeTarget(nextEdge) : null
  }

  await prisma.automationRun.update({
    where: { id: run.id },
    data: { status: "completed", completed_at: new Date() },
  })
  await prisma.automation.update({
    where: { id: automation.id },
    data: { run_count: { increment: 1 } },
  })
}

async function failRun(runId: number, message: string): Promise<void> {
  await prisma.automationRun.update({
    where: { id: runId },
    data: { status: "failed", error: message.slice(0, 65535), completed_at: new Date() },
  })
}

// ─── Trigger fan-out ────────────────────────────────────────────────────────

/**
 * Reconcile bus event names → Automation.trigger_type values. Several trigger
 * types can react to one event (e.g. message.received drives keyword, generic
 * inbound_message and message_received automations). Rows imported from a
 * Laravel database keep the dotted spelling; triggerTypeVariants() adds those.
 */
export const EVENT_TRIGGER_MAP: Record<string, string[]> = {
  "message.received": ["inbound_message", "message_received", "keyword"],
  "contact.created": ["contact_created"],
  "contact.tag_added": ["tag_added"],
  "order.placed": ["order_placed"],
  "order.fulfilled": ["order_fulfilled"],
  "order.cancelled": ["order_cancelled"],
  "cart.abandoned": ["cart_abandoned"],
  "customer.created": ["customer_created"],
  "form.submitted": ["form_submitted"],
  "lead.stage_changed": ["lead_stage_changed"],
  "lead.qualified": ["lead_qualified"],
  "lead.won": ["lead_won"],
  "lead.lost": ["lead_lost"],
  // "campaign.sent" is deliberately absent: there is no per-contact trigger for
  // campaign completion (AutomationTriggerListener::handleCampaignCompleted is a no-op).
}

function intFrom(value: unknown): number | null {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : null
}

/** Build the run context from an event payload (strips routing keys). */
function buildContext(payload: Ctx): Ctx {
  const { workspace_id, workspaceId, contact_id, contactId, event, ...rest } = payload as Record<
    string,
    unknown
  >
  void workspace_id
  void workspaceId
  void contact_id
  void contactId
  void event
  const ctx: Ctx = { ...rest }
  if (ctx.context && typeof ctx.context === "object" && !Array.isArray(ctx.context)) {
    Object.assign(ctx, ctx.context as Ctx)
    delete ctx.context
  }
  return ctx
}

/** trigger_config.keywords filter — case-insensitive "body contains any keyword". */
export function matchesKeywords(triggerConfig: unknown, messageBody: string): boolean {
  const cfg = triggerConfig && typeof triggerConfig === "object" ? (triggerConfig as Ctx) : {}
  const keywords = Array.isArray(cfg.keywords)
    ? (cfg.keywords as unknown[]).map((kw) => String(kw ?? "")).filter((kw) => kw !== "")
    : []
  if (keywords.length === 0) return true
  const bodyLower = messageBody.toLowerCase()
  return keywords.some((kw) => bodyLower.includes(kw.toLowerCase()))
}

/**
 * Fan a domain event out to every active workspace automation whose trigger_type
 * matches (see EVENT_TRIGGER_MAP). Consumed by the automation "trigger" worker
 * job that bus.ts enqueues. Mirrors AutomationTriggerListener. Returns the ids
 * of the runs it started.
 */
export async function triggerAutomationsForEvent(event: string, rawPayload: Ctx): Promise<number[]> {
  const workspaceId = intFrom(rawPayload.workspace_id ?? rawPayload.workspaceId)
  if (!workspaceId) return []
  const contactId = contactIdFrom(event, rawPayload)

  // Token-triggered webhook automations (payload carries the automation id).
  if (event === "automation.webhook") {
    const automationId = intFrom(rawPayload.automationId ?? rawPayload.automation_id)
    if (!automationId) return []
    const automation = await prisma.automation.findFirst({
      where: {
        id: automationId,
        workspace_id: workspaceId,
        status: "active",
        trigger_type: { in: triggerTypeVariants(["webhook"]) },
      },
    })
    if (!automation) return []
    const runId = await triggerWebhookAutomation(automation, contactId, {
      payload: rawPayload.payload ?? {},
    })
    return runId ? [runId] : []
  }

  let payload = rawPayload
  let messageBody = ""
  let resumedAutomationIds: number[] = []

  if (event === "message.received") {
    // Only a contact's own message can drive a flow; never an outbound echo.
    if (String(rawPayload.direction ?? "in") !== "in") return []
    if (!contactId) return []

    payload = normalizeEventPayload(event, rawPayload)
    messageBody = String(payload.message_body ?? "")

    // Evaluate each inbound message exactly once, however many times the event
    // reaches us (a retried webhook, parallel workers, a double emit).
    const messageId = intFrom(payload.message_id)
    if (messageId && !(await acquireLock(`automation_trigger_lock:${messageId}`, 60))) return []

    // A reply to an "Ask question" node resumes the parked run. That same message
    // must not also restart the automation from its trigger, otherwise every
    // answer re-asks the question and runs pile up in "waiting".
    resumedAutomationIds = await resumeAwaitingReplies(workspaceId, contactId, messageBody)
  }

  const triggerTypes = EVENT_TRIGGER_MAP[event]
  if (!triggerTypes) return []
  // Every Laravel trigger is per-contact (fire()/fireWithConfig() take a contact
  // id); an event without one has nobody for the flow to act on.
  if (!contactId) return []

  const automations = await prisma.automation.findMany({
    where: {
      workspace_id: workspaceId,
      status: "active",
      trigger_type: { in: triggerTypeVariants(triggerTypes) },
      ...(resumedAutomationIds.length > 0 ? { id: { notIn: resumedAutomationIds } } : {}),
    },
    orderBy: { id: "asc" },
  })
  if (automations.length === 0) return []

  const context = buildContext(payload)
  const started: number[] = []

  for (const automation of automations) {
    // Keyword trigger + optional keyword filter on inbound_message / message_received.
    if (event === "message.received" && !matchesKeywords(automation.trigger_config, messageBody)) continue
    const runId = await guardedTriggerForContact(automation, contactId, context)
    if (runId) started.push(runId)
  }
  return started
}

/**
 * Resume runs parked on an "Ask question" node — store the reply in the
 * configured context variable and continue from the node after the question.
 * Mirrors AutomationEngine::resumeAwaitingReplies.
 *
 * @returns ids of the automations whose run was resumed by this message
 */
export async function resumeAwaitingReplies(
  workspaceId: number,
  contactId: number,
  messageBody: string
): Promise<number[]> {
  const runs = await prisma.automationRun.findMany({
    where: { contact_id: contactId, status: "waiting", automation: { workspace_id: workspaceId } },
  })

  const resumed: number[] = []

  for (const run of runs) {
    const context = { ...(((run.context as Ctx) ?? {}) as Ctx) }
    if (!context._awaiting_reply) continue // a plain wait/delay — not awaiting a reply

    const varName = String(context._reply_var || "answer")
    context[varName] = messageBody
    delete context._awaiting_reply
    delete context._reply_var

    // Atomic claim: only the first message flips the run out of 'waiting'.
    // A second delivery racing us sees zero affected rows and must not queue a
    // second execution of the same run.
    const claimed = await prisma.automationRun.updateMany({
      where: { id: run.id, status: "waiting" },
      data: { status: "pending", context: context as Prisma.InputJsonValue },
    })
    if (claimed.count === 0) continue

    resumed.push(run.automation_id)
    await dispatch(QUEUES.automation, "execute", { runId: run.id })
  }

  return resumed
}

/**
 * Start a run for a contact — AutomationEngine::triggerForContact. Returns the
 * run id, or null when the automation is not active or the contact already has
 * a run in flight for it. Used by the v1 API, sub-flows and the event fan-out.
 */
export async function triggerForContact(
  automation: Pick<Automation, "id" | "status">,
  contactId: number,
  context: Ctx = {}
): Promise<number | null> {
  return guardedTriggerForContact(automation, contactId, context)
}

/**
 * Webhook-triggered run — AutomationTriggerListener::handleAutomationWebhookReceived.
 * Requires an active automation whose trigger is the webhook trigger; with a
 * matched contact it goes through the guarded trigger, otherwise it starts a
 * contactless run.
 */
export async function triggerWebhookAutomation(
  automation: Pick<Automation, "id" | "status" | "trigger_type">,
  contactId: number | null,
  context: Ctx = {}
): Promise<number | null> {
  if (automation.status !== "active" || !isWebhookTrigger(automation.trigger_type)) return null
  if (contactId) return guardedTriggerForContact(automation, contactId, context)
  return triggerWithoutContact(automation.id, context)
}

// ─── Test / dry-run (builder "Test" button) ─────────────────────────────────

export interface TestStep {
  node_id: string
  node_type: string
  label: string | null
  result: string
  message: string
  output?: Record<string, unknown> | null
  branch: string | null
}

export interface TestRunResult {
  ok: boolean
  error?: string
  steps: TestStep[]
  context?: Ctx
  contact?: { name: string; email: string | null; phone: string | null }
}

function sampleContact(workspaceId: number): Contact {
  return {
    id: 0,
    workspace_id: workspaceId,
    first_name: "Test",
    last_name: "Contact",
    email: "test.contact@example.com",
    phone_e164: "+15555550123",
    language: "en",
    country: "US",
    custom_fields: null,
  } as unknown as Contact
}

function defaultTestContext(): Ctx {
  return {
    message_body: "Hi",
    message_channel: "whatsapp",
    order_number: "1042",
    order_total: "49.00",
    order_currency: "USD",
    tracking_url: "https://example.com/track/1042",
    store_name: "Demo Store",
    cart_total: "49.00",
    recovery_url: "https://example.com/cart/abc",
  }
}

function snippet(s: string, n = 40): string {
  const t = String(s ?? "").trim()
  return t.length > n ? `${t.slice(0, n)}…` : t
}

/** Describe what a node WOULD do — no side effects. Mirrors AutomationEngine::previewNode. */
function previewNode(type: string, data: Ctx, contact: Contact, context: Ctx): NodeResult {
  const render = (v: unknown) => renderTokens(String(v ?? ""), contact, context)
  const ok = (message: string, extra: Partial<NodeResult> = {}): NodeResult => ({ status: "ok", message, ...extra })
  const err = (message: string): NodeResult => ({ status: "error", message })
  const skip = (message: string): NodeResult => ({ status: "skipped", message })
  const has = (k: string) => data[k] != null && String(data[k]) !== ""

  switch (type) {
    case "send_whatsapp":
    case "send_message":
      return ok(`Would send WhatsApp: "${snippet(render(data.body))}"`)
    case "end":
      return ok("Flow ends here.")
    case "send_sms":
      return ok(`Would send SMS: "${snippet(render(data.body))}"`)
    case "send_email":
      return has("subject")
        ? ok(`Would email "${snippet(render(data.subject))}" to ${contact.email}`)
        : err("Email subject is required.")
    case "send_template":
      return has("template_name") || has("template_ref")
        ? ok(`Would send template "${String(data.template_name ?? data.template_ref)}" (${String(data.language ?? "en")}).`)
        : err("No template selected.")
    case "send_media":
      return has("link")
        ? ok(`Would send ${String(data.media_type ?? "image")}: ${snippet(render(data.link), 50)}`)
        : err("Media link is required.")
    case "send_sequence":
      return ok(`Would send ${parseSteps(data.steps).length} sequence step(s).`)
    case "quick_replies":
      return ok(`Would send buttons: ${toList(data.buttons).slice(0, 3).join(" · ") || "—"}`)
    case "list_message":
      return ok(`Would send a list with ${parseRows(data.rows).length} item(s).`)
    case "ask_question": {
      const v = (data.variable != null && String(data.variable) !== "" ? String(data.variable) : "answer")
      return ok(`Would ask: "${snippet(render(data.question))}" → saved to {{context.${v}}}`, {
        context_update: { [v]: "[sample reply]" },
      })
    }
    case "wait":
      return ok(`Would wait ${Number(data.amount ?? 1)} ${String(data.unit ?? "minutes")} (skipped in test).`)
    case "webhook":
      return has("url")
        ? ok(`Would call ${String(data.method ?? "POST").toUpperCase()} ${snippet(render(data.url), 50)}`, {
            context_update: { webhook_status: 200 },
          })
        : err("Webhook URL missing.")
    case "run_subflow":
      return ok(`Would run sub-flow ${String(data.subflow_name ?? data.automation_uuid ?? "?")}.`)
    case "ai_reply":
      return ok(`Would generate an AI reply${data.chatbot_id ? ` via chatbot #${data.chatbot_id}` : ""} and send it.`, {
        context_update: { last_ai_reply: "[AI generated reply]" },
      })
    case "add_tag":
      return has("tag") ? ok(`Would add tag "${String(data.tag)}".`) : skip("No tag name.")
    case "remove_tag":
      return has("tag") ? ok(`Would remove tag "${String(data.tag)}".`) : skip("No tag name.")
    case "update_contact":
      return has("field")
        ? ok(`Would set contact.${String(data.field)} = "${snippet(render(data.value))}".`)
        : skip("No field selected.")
    case "assign_agent":
      return ok(data.agent_name ? `Would assign to ${String(data.agent_name)}.` : "Would hand off to a human agent.")
    case "add_to_campaign":
      return has("campaign_id") ? ok(`Would add contact to campaign #${data.campaign_id}.`) : skip("No campaign selected.")
    case "cta_button":
      return ok(`Would send CTA "${String(data.display_text ?? "Open")}" → ${snippet(render(data.url), 40)}`)
    case "send_location":
      return ok(`Would send location ${String(data.latitude ?? "?")}, ${String(data.longitude ?? "?")}.`)
    case "send_poll":
      return ok(`Would send a poll: "${snippet(render(data.question))}"`)
    case "run_chatbot":
      return has("chatbot_id")
        ? ok(`Would run chatbot #${data.chatbot_id} and send the reply.`, { context_update: { last_ai_reply: "[chatbot reply]" } })
        : err("No chatbot selected.")
    case "book_appointment":
      return ok(`Would book "${snippet(render(data.summary ?? "Appointment"), 30)}" at ${String(data.start ?? "?")}.`, {
        context_update: { appointment_link: "https://calendar.example.com/evt" },
      })
    case "google_meet":
      return ok(`Would create a Google Meet for "${snippet(render(data.summary ?? "Meeting"), 30)}".`, {
        context_update: { meet_url: "https://meet.google.com/abc-defg-hij" },
      })
    case "whatsapp_form":
      return has("flow_id") ? ok(`Would send WhatsApp flow #${data.flow_id}.`) : err("Flow ID is required.")
    case "whatsapp_catalog":
      return ok("Would send the WhatsApp catalog.")
    case "woocommerce_product":
    case "shopify_product":
      return has("product_id") ? ok(`Would send product #${data.product_id}.`) : err("No product selected.")
    case "google_sheets":
      return has("spreadsheet_id")
        ? ok(`Would ${String(data.mode ?? "append")} Google Sheet range ${String(data.range ?? "")}.`)
        : err("Spreadsheet ID is required.")
    case "google_docs":
      return has("template_doc_id")
        ? ok("Would generate a Google Doc from template.", { context_update: { doc_url: "https://docs.google.com/document/d/sample" } })
        : err("Template document ID is required.")
    case "google_forms":
      return has("form_id")
        ? String(data.mode ?? "send_link") === "read_response"
          ? ok("Would read the latest Google Form response.", {
              context_update: { [`${String(data.result_var || "form")}_json`]: "{}" },
            })
          : ok("Would share the Google Form link.", { context_update: { form_url: "https://docs.google.com/forms/d/sample/viewform" } })
        : err("Form ID is required.")
    default:
      return skip(`Unknown node type: ${type}`)
  }
}

/**
 * Simulate a run for the builder's "Test" button. Evaluates conditions for real
 * (read-only) but only previews side-effecting nodes. Mirrors AutomationEngine::testRun.
 */
export async function testRun(
  automation: Automation,
  rawNodes: unknown,
  rawEdges: unknown,
  seedContext: Ctx = {}
): Promise<TestRunResult> {
  const nodes = asNodes(rawNodes)
  const edges = asEdges(rawEdges)
  const contact = sampleContact(automation.workspace_id)
  let context: Ctx = { ...defaultTestContext(), ...seedContext }

  const trigger = nodes.find((n) => isTriggerNode(n) || nodeData(n).triggerType != null)
  if (!trigger) return { ok: false, error: "Add a trigger to start the automation.", steps: [] }

  const triggerType =
    normalizeTriggerType(automation.trigger_type ?? (nodeData(trigger).triggerType as string | undefined)) ?? null
  if (!triggerType) return { ok: false, error: "Pick a trigger type before testing.", steps: [] }

  const firstEdge = edges.find((e) => edgeSource(e) === nodeId(trigger))
  let currentId: string | null = firstEdge ? edgeTarget(firstEdge) : null
  if (!currentId) return { ok: false, error: "Connect the trigger to at least one step.", steps: [] }

  const steps: TestStep[] = []
  const visited = new Set<string>()
  let budget = 60

  while (currentId && budget-- > 0) {
    if (visited.has(currentId)) {
      steps.push({
        node_id: currentId,
        node_type: "loop",
        label: null,
        result: "skipped",
        message: "Loop detected — stopping here.",
        branch: null,
      })
      break
    }
    visited.add(currentId)

    const node = nodes.find((n) => nodeId(n) === currentId)
    if (!node) break
    const type = nodeType(node)
    const data = nodeData(node)

    let branch: string | null = null
    let result: NodeResult
    if (type === "condition") {
      const passed = await evaluateCondition(data, contact, context)
      branch = passed ? "true" : "false"
      result = {
        status: "ok",
        message: `Condition: ${String(data.field ?? "")} ${String(data.operator ?? "equals")} ${String(data.value ?? "")} → ${passed ? "true" : "false"}`,
      }
    } else {
      result = previewNode(type, data, contact, context)
    }

    context = { ...context, ...(result.context_update ?? {}) }
    steps.push({
      node_id: currentId,
      node_type: type,
      label: (data.label as string) ?? null,
      result: result.status ?? "ok",
      message: result.message ?? "",
      output: result.output ?? null,
      branch,
    })

    if ((result.status ?? "ok") === "error") break
    if (type === "end") break

    const nextEdge = edges.find(
      (e) => edgeSource(e) === currentId && (branch === null || edgeHandle(e) === branch)
    )
    currentId = nextEdge ? edgeTarget(nextEdge) : null
  }

  return {
    ok: true,
    steps,
    context,
    contact: { name: [contact.first_name, contact.last_name].filter(Boolean).join(" "), email: contact.email, phone: contact.phone_e164 },
  }
}

import { llmChat } from "@/modules/ai/services/llm/gateway"
import type { LlmMessage } from "@/modules/ai/services/llm/providers"
import { normalizeTriggerType } from "../trigger-types"

/**
 * Turn a natural-language description into a ready-to-run automation graph
 * (trigger + nodes + edges) using the workspace's configured LLM provider.
 * Port of app/Modules/Automation/Services/WorkflowGenerator.php.
 *
 * The model output is never trusted blindly: every node/trigger type is
 * validated against what the engine can execute, dangling edges are dropped, a
 * single trigger is guaranteed, and connectivity is repaired — so the result
 * always loads in the builder and runs through the engine.
 *
 * Output shape matches the WhatsMax builder: {id, type, config} nodes and
 * {from, to, branch} edges (the shape automationUpdateSchema validates).
 */

/** Node types the engine can execute (mirrors executeNode + the builder palette). */
const NODE_TYPES = [
  "send_whatsapp", "send_template", "send_media", "send_sequence", "quick_replies", "list_message",
  "send_sms", "send_email", "ask_question", "condition", "wait", "webhook", "run_subflow", "ai_reply",
  "add_tag", "remove_tag", "update_contact", "assign_agent", "add_to_campaign", "cta_button",
  "send_location", "send_poll", "run_chatbot", "book_appointment", "google_meet", "whatsapp_form",
  "whatsapp_catalog", "woocommerce_product", "shopify_product", "google_sheets", "google_docs",
]

/** Trigger types the engine understands (mirrors schemas.ts TRIGGER_TYPES). */
const TRIGGER_TYPES = [
  "contact_created", "tag_added", "message_received", "keyword", "campaign_sent", "form_submitted",
  "webhook", "order_placed", "order_fulfilled", "order_cancelled", "cart_abandoned", "customer_created",
  "lead_stage_changed", "lead_qualified", "lead_won", "lead_lost",
]

export interface GeneratedNode {
  id: string
  type: string
  config: Record<string, unknown>
  /** Canvas coordinates from the layered auto-layout (see layoutGraph). */
  position?: { x: number; y: number }
}
export interface GeneratedEdge {
  from: string
  to: string
  branch: string | null
}
export interface GeneratedWorkflow {
  name: string
  trigger_type: string
  trigger_config: Record<string, unknown>
  nodes: GeneratedNode[]
  edges: GeneratedEdge[]
}

export interface RawSpec {
  name?: unknown
  trigger_type?: unknown
  trigger_config?: unknown
  nodes?: unknown
  edges?: unknown
}

export async function generateWorkflow(workspaceId: number, prompt: string): Promise<GeneratedWorkflow> {
  const messages: LlmMessage[] = [
    { role: "system", content: systemPrompt() },
    { role: "user", content: `Build an automation for this request:\n\n${prompt.trim()}` },
  ]

  const response = await llmChat(workspaceId, messages, { max_tokens: 3000 })
  const spec = decode(response.text)
  if (!spec || typeof spec !== "object") {
    throw new Error("The AI did not return a valid workflow. Try rephrasing your request.")
  }
  return normalise(spec as RawSpec)
}

function systemPrompt(): string {
  const nodeTypes = NODE_TYPES.join(", ")
  const triggerTypes = TRIGGER_TYPES.join(", ")
  return `You are an automation workflow architect for a WhatsApp / omnichannel messaging platform.
Convert the user's request into ONE automation expressed as strict JSON. Output ONLY the JSON
object — no prose, no markdown, no code fences.

Shape:
{
  "name": "<short title, max 60 chars>",
  "trigger_type": "<one of: ${triggerTypes}>",
  "trigger_config": { },
  "nodes": [ { "id": "n1", "type": "<node type>", "config": { ... } } ],
  "edges": [ { "from": "trigger-1", "to": "n1" }, { "from": "n1", "to": "n2" } ]
}

Rules:
- The trigger is implicit: its node id is always "trigger-1". Do NOT list it in "nodes"; only
  reference it as an edge source. Every "nodes" entry needs a unique "id" and a valid "type".
- Connect nodes with "edges". The flow must start with an edge whose "from" is "trigger-1".
- Allowed node types: ${nodeTypes}.
- For a "keyword" trigger, set trigger_config to { "keywords": ["word1","word2"] }.
- Prefer nodes that need no external setup: send_whatsapp, send_template, send_media, quick_replies,
  list_message, ask_question, condition, wait, add_tag, remove_tag, update_contact, send_email, ai_reply,
  cta_button, send_poll. Only use run_subflow, assign_agent, add_to_campaign, run_chatbot, book_appointment,
  google_meet, whatsapp_form, whatsapp_catalog, woocommerce_product, shopify_product, google_sheets or
  google_docs when the request clearly asks for it.
- Personalise text with tokens: {{contact.name}}, {{contact.first_name}}, {{contact.email}}, {{contact.phone}},
  {{message.body}}, {{context.<key>}}. Order/cart triggers also expose {{context.order_number}},
  {{context.order_total}}, {{context.order_currency}}, {{context.tracking_url}}, {{context.cart_total}},
  {{context.recovery_url}}.

Node "config" by type:
- send_whatsapp / send_sms: { "body": "text" }
- send_email: { "subject": "text", "body": "text" }
- send_template: { "template_name": "name", "language": "en", "variables": "one value per line" }
- send_media: { "media_type": "image|video|document|audio", "link": "https://...", "caption": "text" }
- send_sequence: { "steps": [ { "kind": "text", "body": "..." }, { "kind": "media", "media_type": "image", "link": "https://...", "caption": "..." } ] }
- quick_replies: { "body": "text", "buttons": ["Yes","No","Maybe"] }  (max 3 buttons)
- list_message: { "body": "text", "button_label": "Menu", "section_title": "Options", "rows": "Title|Description per line" }
- ask_question: { "question": "text", "variable": "snake_case_key", "channel": "whatsapp" }
- condition: { "field": "contact.name|contact.email|contact.phone|contact.tag|message.body|context.<key>", "operator": "equals|not_equals|contains|not_contains|exists|not_exists|gt|lt", "value": "text" }
  A condition has TWO outgoing edges: one with "branch": "true" and one with "branch": "false".
- wait: { "amount": 1, "unit": "minutes|hours|days" }
- webhook: { "url": "https://...", "method": "POST", "headers": "{\\"K\\":\\"V\\"}", "payload": "{\\"k\\":\\"v\\"}" }
- ai_reply: { "prompt": "instructions for the AI", "channel": "whatsapp" }
- add_tag / remove_tag: { "tag": "name" }
- update_contact: { "field": "name|email|phone|notes", "value": "text" }
- cta_button: { "body": "text", "display_text": "Open", "url": "https://..." }
- send_poll: { "question": "text", "options": ["A","B","C"] }
- send_location: { "latitude": "37.42", "longitude": "-122.08", "name": "Place", "address": "Street" }
- book_appointment / google_meet: { "summary": "text", "start": "{{context.start}}", "duration_minutes": 30 }
- whatsapp_form: { "flow_id": "123", "body": "text", "flow_cta": "Open form" }

Keep it focused: 2–6 nodes is ideal. Make every message specific and useful.`
}

/** Extract a JSON object from the model reply, tolerating code fences / stray prose. */
function decode(raw: string): unknown {
  let text = String(raw ?? "").trim()
  text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "")
  try {
    return JSON.parse(text.trim())
  } catch {
    /* fall through */
  }
  const start = text.indexOf("{")
  const end = text.lastIndexOf("}")
  if (start !== -1 && end !== -1 && end > start) {
    try {
      return JSON.parse(text.slice(start, end + 1))
    } catch {
      return null
    }
  }
  return null
}

function uniqueId(candidate: string, used: Set<string>): string {
  let id = candidate !== "" ? candidate : "n"
  let n = 1
  while (used.has(id)) id = `${candidate}-${n++}`
  return id
}

/** Validate + repair a raw model spec into a graph the builder and engine accept. */
export function normalise(spec: RawSpec): GeneratedWorkflow {
  // Models trained on the Laravel product answer with dotted names now and then.
  const requested = typeof spec.trigger_type === "string" ? String(normalizeTriggerType(spec.trigger_type)) : ""
  const triggerType = TRIGGER_TYPES.includes(requested) ? requested : "contact_created"

  const triggerConfig =
    spec.trigger_config && typeof spec.trigger_config === "object" && !Array.isArray(spec.trigger_config)
      ? (spec.trigger_config as Record<string, unknown>)
      : {}

  // ── Action nodes ──
  const nodes: GeneratedNode[] = []
  const idMap = new Map<string, string>()
  const used = new Set<string>()
  let i = 0

  const rawNodes = Array.isArray(spec.nodes) ? spec.nodes : []
  for (const raw of rawNodes) {
    if (!raw || typeof raw !== "object") continue
    const r = raw as { id?: unknown; type?: unknown; config?: unknown; data?: unknown }
    const type = typeof r.type === "string" ? r.type : null
    if (!type || !NODE_TYPES.includes(type)) continue // skip trigger / hallucinated types

    const origId = r.id != null ? String(r.id) : ""
    const id = uniqueId(origId !== "" && origId !== "trigger-1" ? origId : `${type}-${i}`, used)
    used.add(id)
    if (origId !== "") idMap.set(origId, id)

    const cfgSource = r.config ?? r.data
    const config = cfgSource && typeof cfgSource === "object" ? (cfgSource as Record<string, unknown>) : {}
    nodes.push({ id, type, config })
    i++
  }

  // Always seed exactly one trigger node at the top.
  idMap.set("trigger-1", "trigger-1")
  nodes.unshift({ id: "trigger-1", type: "trigger", config: {} })

  const validIds = new Set(nodes.map((n) => n.id))

  // ── Edges ──
  let edges: GeneratedEdge[] = []
  const seen = new Set<string>()
  const rawEdges = Array.isArray(spec.edges) ? spec.edges : []
  for (const raw of rawEdges) {
    if (!raw || typeof raw !== "object") continue
    const r = raw as { from?: unknown; to?: unknown; branch?: unknown; source?: unknown; target?: unknown; sourceHandle?: unknown }
    const srcRaw = String(r.from ?? r.source ?? "")
    const tgtRaw = String(r.to ?? r.target ?? "")
    const source = idMap.get(srcRaw) ?? srcRaw
    const target = idMap.get(tgtRaw) ?? tgtRaw
    if (!validIds.has(source) || !validIds.has(target) || source === target) continue

    const handleRaw = r.branch ?? r.sourceHandle
    const branch = handleRaw === "true" || handleRaw === "false" ? (handleRaw as string) : null
    const key = `${source}>${target}>${branch ?? ""}`
    if (seen.has(key)) continue
    seen.add(key)
    edges.push({ from: source, to: target, branch })
  }

  edges = ensureConnectivity(nodes, edges)
  layoutGraph(nodes, edges)

  const name =
    typeof spec.name === "string" && spec.name.trim() !== "" ? spec.name.trim().slice(0, 120) : "AI Automation"

  return { name, trigger_type: triggerType, trigger_config: triggerConfig, nodes, edges }
}

/** Guarantee the trigger reaches the flow; fall back to a linear chain in node order. */
function ensureConnectivity(nodes: GeneratedNode[], edges: GeneratedEdge[]): GeneratedEdge[] {
  const actionIds = nodes.map((n) => n.id).filter((id) => id !== "trigger-1")
  if (actionIds.length === 0) return edges

  if (edges.length === 0) {
    const chain = ["trigger-1", ...actionIds]
    const out: GeneratedEdge[] = []
    for (let k = 0; k < chain.length - 1; k++) out.push({ from: chain[k], to: chain[k + 1], branch: null })
    return out
  }

  const hasTriggerEdge = edges.some((e) => e.from === "trigger-1")
  if (!hasTriggerEdge) {
    const targets = new Set(edges.map((e) => e.to))
    const entry = actionIds.find((id) => !targets.has(id)) ?? actionIds[0]
    edges.unshift({ from: "trigger-1", to: entry, branch: null })
  }
  return edges
}

/**
 * Layered top-down auto-layout via BFS from the trigger, spreading siblings
 * horizontally (280px) so condition true/false branches sit side by side instead
 * of stacking in one column. Port of WorkflowGenerator::layout. Mutates `nodes`.
 */
export function layoutGraph(
  nodes: { id: string; position?: { x: number; y: number } }[],
  edges: { from: string; to: string }[]
): void {
  const adj = new Map<string, string[]>()
  for (const e of edges) adj.set(e.from, [...(adj.get(e.from) ?? []), e.to])

  const level = new Map<string, number>([["trigger-1", 0]])
  const queue = ["trigger-1"]
  while (queue.length > 0) {
    const cur = queue.shift() as string
    for (const next of adj.get(cur) ?? []) {
      if (!level.has(next)) {
        level.set(next, (level.get(cur) ?? 0) + 1)
        queue.push(next)
      }
    }
  }

  // Any node not reached from the trigger is stacked below everything else.
  let maxLevel = Math.max(0, ...level.values())
  for (const n of nodes) if (!level.has(n.id)) level.set(n.id, ++maxLevel)

  const byLevel = new Map<number, string[]>()
  for (const [id, lvl] of level) byLevel.set(lvl, [...(byLevel.get(lvl) ?? []), id])

  const pos = new Map<string, { x: number; y: number }>()
  for (const [lvl, ids] of byLevel) {
    ids.forEach((id, idx) => {
      pos.set(id, { x: Math.trunc(250 + (idx - (ids.length - 1) / 2) * 280), y: 50 + lvl * 150 })
    })
  }

  for (const n of nodes) {
    const p = pos.get(n.id)
    if (p) n.position = p
  }
}

import {
  LayoutTemplate,
  Image as ImageIcon,
  Layers,
  MousePointerClick,
  List as ListIcon,
  Phone,
  Mail,
  HelpCircle,
  GitBranch,
  Clock,
  Webhook,
  Workflow,
  Sparkles,
  Tag,
  Scissors,
  UserCog,
  UserCheck,
  Megaphone,
  ExternalLink,
  MapPin,
  BarChart3,
  Bot,
  CalendarClock,
  Video,
  ClipboardList,
  ClipboardCheck,
  ShoppingBag,
  ShoppingCart,
  Store,
  Sheet as SheetIcon,
  FileText,
  MessageSquare,
  UserRound,
  MessageCircle,
  Link2,
  Hash,
  PackageCheck,
  PackageX,
  UserPlus,
  Columns3,
  Flame,
  Trophy,
  ThumbsDown,
  type LucideIcon,
} from "lucide-react"

/**
 * Builder node + trigger catalogue — the port of the NODE_DEFS / TRIGGER_TYPES
 * constants in resources/js/Pages/Automation/Builder.jsx. Every node type here
 * has a matching executor in modules/automation/services/node-executors.ts.
 *
 * `color` is a raw hex so it can drive inline accents (icon chips, react-flow
 * handles, minimap) identically in light and dark mode.
 */

export type NodeCategory =
  | "send"
  | "listen"
  | "logic"
  | "ai"
  | "contact"
  | "engage"
  | "commerce"
  | "integrations"

/** Palette group order (mirrors CATEGORY_ORDER in Builder.jsx). */
export const CATEGORY_ORDER: NodeCategory[] = [
  "send",
  "listen",
  "logic",
  "ai",
  "contact",
  "engage",
  "commerce",
  "integrations",
]

/** Palette group heading keys (Laravel: automation.category_<cat>), resolved with t() at render time. */
export const CATEGORY_LABEL_KEYS: Record<NodeCategory, string> = {
  send: "automation.category_send",
  listen: "automation.category_listen",
  logic: "automation.category_logic",
  ai: "automation.category_ai",
  contact: "automation.category_contact",
  engage: "automation.category_engage",
  commerce: "automation.category_commerce",
  integrations: "automation.category_integrations",
}

export interface NodeDef {
  type: string
  /** i18n key of the palette label (Laravel: automation.node_<type>). */
  labelKey: string
  /** i18n key of the one-line description shown as the palette tooltip. */
  descriptionKey: string
  icon: LucideIcon
  /** Accent colour (hex) used for the icon chip, handles and minimap. */
  color: string
  category: NodeCategory
  /** Condition nodes emit true/false handles instead of a single output. */
  branching?: boolean
}

export const NODE_DEFS: Record<string, NodeDef> = {
  // ── SEND ──────────────────────────────────────────────────────────────
  send_whatsapp: {
    type: "send_whatsapp",
    labelKey: "automation.node_send_whatsapp",
    descriptionKey: "automation.node_desc_send_whatsapp",
    icon: MessageSquare,
    color: "#25D366",
    category: "send",
  },
  send_template: {
    type: "send_template",
    labelKey: "automation.node_send_template",
    descriptionKey: "automation.node_desc_send_template",
    icon: LayoutTemplate,
    color: "#16a34a",
    category: "send",
  },
  send_media: {
    type: "send_media",
    labelKey: "automation.node_send_media",
    descriptionKey: "automation.node_desc_send_media",
    icon: ImageIcon,
    color: "#0d9488",
    category: "send",
  },
  send_sequence: {
    type: "send_sequence",
    labelKey: "automation.node_send_sequence",
    descriptionKey: "automation.node_desc_send_sequence",
    icon: Layers,
    color: "#0891b2",
    category: "send",
  },
  quick_replies: {
    type: "quick_replies",
    labelKey: "automation.node_quick_replies",
    descriptionKey: "automation.node_desc_quick_replies",
    icon: MousePointerClick,
    color: "#7c3aed",
    category: "send",
  },
  list_message: {
    type: "list_message",
    labelKey: "automation.node_list_message",
    descriptionKey: "automation.node_desc_list_message",
    icon: ListIcon,
    color: "#6d28d9",
    category: "send",
  },
  send_sms: {
    type: "send_sms",
    labelKey: "automation.node_send_sms",
    descriptionKey: "automation.node_desc_send_sms",
    icon: Phone,
    color: "#6366f1",
    category: "send",
  },
  send_email: {
    type: "send_email",
    labelKey: "automation.node_send_email",
    descriptionKey: "automation.node_desc_send_email",
    icon: Mail,
    color: "#0ea5e9",
    category: "send",
  },
  // ── LISTEN ────────────────────────────────────────────────────────────
  ask_question: {
    type: "ask_question",
    labelKey: "automation.node_ask_question",
    descriptionKey: "automation.node_desc_ask_question",
    icon: HelpCircle,
    color: "#ea580c",
    category: "listen",
  },
  // ── LOGIC ─────────────────────────────────────────────────────────────
  condition: {
    type: "condition",
    labelKey: "automation.node_condition",
    descriptionKey: "automation.node_desc_condition",
    icon: GitBranch,
    color: "#8b5cf6",
    category: "logic",
    branching: true,
  },
  wait: {
    type: "wait",
    labelKey: "automation.node_wait",
    descriptionKey: "automation.node_desc_wait",
    icon: Clock,
    color: "#f59e0b",
    category: "logic",
  },
  webhook: {
    type: "webhook",
    labelKey: "automation.node_webhook",
    descriptionKey: "automation.node_desc_webhook",
    icon: Webhook,
    color: "#64748b",
    category: "logic",
  },
  run_subflow: {
    type: "run_subflow",
    labelKey: "automation.node_run_subflow",
    descriptionKey: "automation.node_desc_run_subflow",
    icon: Workflow,
    color: "#475569",
    category: "logic",
  },
  // ── AI ────────────────────────────────────────────────────────────────
  ai_reply: {
    type: "ai_reply",
    labelKey: "automation.node_ai_reply",
    descriptionKey: "automation.node_desc_ai_reply",
    icon: Sparkles,
    color: "#7c3aed",
    category: "ai",
  },
  // ── CONTACT ───────────────────────────────────────────────────────────
  add_tag: {
    type: "add_tag",
    labelKey: "automation.node_add_tag",
    descriptionKey: "automation.node_desc_add_tag",
    icon: Tag,
    color: "#10b981",
    category: "contact",
  },
  remove_tag: {
    type: "remove_tag",
    labelKey: "automation.node_remove_tag",
    descriptionKey: "automation.node_desc_remove_tag",
    icon: Scissors,
    color: "#f43f5e",
    category: "contact",
  },
  update_contact: {
    type: "update_contact",
    labelKey: "automation.node_update_contact",
    descriptionKey: "automation.node_desc_update_contact",
    icon: UserCog,
    color: "#0ea5e9",
    category: "contact",
  },
  assign_agent: {
    type: "assign_agent",
    labelKey: "automation.node_assign_agent",
    descriptionKey: "automation.node_desc_assign_agent",
    icon: UserCheck,
    color: "#0284c7",
    category: "contact",
  },
  add_to_campaign: {
    type: "add_to_campaign",
    labelKey: "automation.node_add_to_campaign",
    descriptionKey: "automation.node_desc_add_to_campaign",
    icon: Megaphone,
    color: "#f97316",
    category: "contact",
  },
  // ── ENGAGE ────────────────────────────────────────────────────────────
  cta_button: {
    type: "cta_button",
    labelKey: "automation.node_cta_button",
    descriptionKey: "automation.node_desc_cta_button",
    icon: ExternalLink,
    color: "#e11d48",
    category: "engage",
  },
  send_location: {
    type: "send_location",
    labelKey: "automation.node_send_location",
    descriptionKey: "automation.node_desc_send_location",
    icon: MapPin,
    color: "#dc2626",
    category: "engage",
  },
  send_poll: {
    type: "send_poll",
    labelKey: "automation.node_send_poll",
    descriptionKey: "automation.node_desc_send_poll",
    icon: BarChart3,
    color: "#9333ea",
    category: "engage",
  },
  run_chatbot: {
    type: "run_chatbot",
    labelKey: "automation.node_run_chatbot",
    descriptionKey: "automation.node_desc_run_chatbot",
    icon: Bot,
    color: "#7c3aed",
    category: "engage",
  },
  book_appointment: {
    type: "book_appointment",
    labelKey: "automation.node_book_appointment",
    descriptionKey: "automation.node_desc_book_appointment",
    icon: CalendarClock,
    color: "#2563eb",
    category: "engage",
  },
  google_meet: {
    type: "google_meet",
    labelKey: "automation.node_google_meet",
    descriptionKey: "automation.node_desc_google_meet",
    icon: Video,
    color: "#16a34a",
    category: "engage",
  },
  whatsapp_form: {
    type: "whatsapp_form",
    labelKey: "automation.node_whatsapp_form",
    descriptionKey: "automation.node_desc_whatsapp_form",
    icon: ClipboardList,
    color: "#0891b2",
    category: "engage",
  },
  // ── COMMERCE ──────────────────────────────────────────────────────────
  whatsapp_catalog: {
    type: "whatsapp_catalog",
    labelKey: "automation.node_whatsapp_catalog",
    descriptionKey: "automation.node_desc_whatsapp_catalog",
    icon: ShoppingBag,
    color: "#16a34a",
    category: "commerce",
  },
  woocommerce_product: {
    type: "woocommerce_product",
    labelKey: "automation.node_woocommerce_product",
    descriptionKey: "automation.node_desc_woocommerce_product",
    icon: ShoppingCart,
    color: "#7f54b3",
    category: "commerce",
  },
  shopify_product: {
    type: "shopify_product",
    labelKey: "automation.node_shopify_product",
    descriptionKey: "automation.node_desc_shopify_product",
    icon: Store,
    color: "#5a8a35",
    category: "commerce",
  },
  // ── INTEGRATIONS ──────────────────────────────────────────────────────
  google_sheets: {
    type: "google_sheets",
    labelKey: "automation.node_google_sheets",
    descriptionKey: "automation.node_desc_google_sheets",
    icon: SheetIcon,
    color: "#0f9d58",
    category: "integrations",
  },
  google_docs: {
    type: "google_docs",
    labelKey: "automation.node_google_docs",
    descriptionKey: "automation.node_desc_google_docs",
    icon: FileText,
    color: "#4285f4",
    category: "integrations",
  },
  google_forms: {
    type: "google_forms",
    labelKey: "automation.node_google_forms",
    descriptionKey: "automation.node_desc_google_forms",
    icon: ClipboardCheck,
    color: "#7248b9",
    category: "integrations",
  },
}

/** Back-compat aliases for graphs saved by the older linear builder. */
export const LEGACY_NODE_TYPES: Record<string, string> = {
  send_message: "send_whatsapp",
}

export function resolveNodeType(type: string): string {
  return LEGACY_NODE_TYPES[type] ?? type
}

export const NODE_DEF_MAP = NODE_DEFS

export function nodeDef(type: string): NodeDef | undefined {
  return NODE_DEFS[resolveNodeType(type)]
}

/** Trigger types the builder can select — reconciled with schemas.ts TRIGGER_TYPES. */
export type TriggerType =
  | "keyword"
  | "inbound_message"
  | "message_received"
  | "contact_created"
  | "tag_added"
  | "webhook"
  | "campaign_sent"
  | "form_submitted"
  | "order_placed"
  | "order_fulfilled"
  | "order_cancelled"
  | "cart_abandoned"
  | "customer_created"
  | "lead_stage_changed"
  | "lead_qualified"
  | "lead_won"
  | "lead_lost"

export interface TriggerDef {
  value: TriggerType
  /** i18n key (Laravel: automation.trigger_<value>). */
  labelKey: string
  descriptionKey: string
  icon: LucideIcon
}

export const TRIGGER_DEFS: TriggerDef[] = [
  {
    value: "keyword",
    labelKey: "automation.trigger_keyword",
    descriptionKey: "automation.trigger_desc_keyword",
    icon: Hash,
  },
  {
    value: "inbound_message",
    labelKey: "automation.trigger_inbound_message",
    descriptionKey: "automation.trigger_desc_inbound_message",
    icon: MessageCircle,
  },
  {
    // Laravel's "message.received" trigger (also what the AI generator emits):
    // any inbound message, optionally narrowed by a keyword filter.
    value: "message_received",
    labelKey: "automation.trigger_message_received",
    descriptionKey: "automation.trigger_desc_message_received",
    icon: MessageCircle,
  },
  {
    value: "contact_created",
    labelKey: "automation.trigger_contact_created",
    descriptionKey: "automation.trigger_desc_contact_created",
    icon: UserRound,
  },
  {
    value: "tag_added",
    labelKey: "automation.trigger_tag_added",
    descriptionKey: "automation.trigger_desc_tag_added",
    icon: Tag,
  },
  {
    value: "webhook",
    labelKey: "automation.trigger_webhook_received",
    descriptionKey: "automation.trigger_desc_webhook",
    icon: Link2,
  },
  {
    value: "campaign_sent",
    labelKey: "automation.trigger_campaign_sent",
    descriptionKey: "automation.trigger_desc_campaign_sent",
    icon: Megaphone,
  },
  {
    value: "form_submitted",
    labelKey: "automation.trigger_form_submitted",
    descriptionKey: "automation.trigger_desc_form_submitted",
    icon: FileText,
  },
  {
    value: "order_placed",
    labelKey: "automation.trigger_order_placed",
    descriptionKey: "automation.trigger_desc_order_placed",
    icon: ShoppingCart,
  },
  {
    value: "order_fulfilled",
    labelKey: "automation.trigger_order_fulfilled",
    descriptionKey: "automation.trigger_desc_order_fulfilled",
    icon: PackageCheck,
  },
  {
    value: "order_cancelled",
    labelKey: "automation.trigger_order_cancelled",
    descriptionKey: "automation.trigger_desc_order_cancelled",
    icon: PackageX,
  },
  {
    value: "cart_abandoned",
    labelKey: "automation.trigger_cart_abandoned",
    descriptionKey: "automation.trigger_desc_cart_abandoned",
    icon: ShoppingBag,
  },
  {
    value: "customer_created",
    labelKey: "automation.trigger_customer_created",
    descriptionKey: "automation.trigger_desc_customer_created",
    icon: UserPlus,
  },
  {
    value: "lead_stage_changed",
    labelKey: "automation.trigger_lead_stage_changed",
    descriptionKey: "automation.trigger_desc_lead_stage_changed",
    icon: Columns3,
  },
  {
    value: "lead_qualified",
    labelKey: "automation.trigger_lead_qualified",
    descriptionKey: "automation.trigger_desc_lead_qualified",
    icon: Flame,
  },
  {
    value: "lead_won",
    labelKey: "automation.trigger_lead_won",
    descriptionKey: "automation.trigger_desc_lead_won",
    icon: Trophy,
  },
  {
    value: "lead_lost",
    labelKey: "automation.trigger_lead_lost",
    descriptionKey: "automation.trigger_desc_lead_lost",
    icon: ThumbsDown,
  },
]

export const TRIGGER_DEF_MAP: Record<string, TriggerDef> = Object.fromEntries(
  TRIGGER_DEFS.map((d) => [d.value, d])
)

/** Triggers whose runs carry order/cart context tokens. */
export const COMMERCE_TRIGGERS = [
  "order_placed",
  "order_fulfilled",
  "order_cancelled",
  "cart_abandoned",
]

export const CONDITION_FIELDS: { value: string; labelKey: string }[] = [
  { value: "contact.name", labelKey: "automation.cond_field_contact_name" },
  { value: "contact.email", labelKey: "automation.cond_field_contact_email" },
  { value: "contact.phone", labelKey: "automation.cond_field_contact_phone" },
  { value: "contact.country", labelKey: "automation.cond_field_contact_country" },
  { value: "contact.language", labelKey: "automation.cond_field_contact_language" },
  { value: "contact.tag", labelKey: "automation.cond_field_contact_tag" },
  { value: "message.body", labelKey: "automation.cond_field_message_body" },
  { value: "context.key", labelKey: "automation.cond_field_context_key" },
]

export const CONDITION_OPERATORS: { value: string; labelKey: string }[] = [
  { value: "equals", labelKey: "automation.op_equals" },
  { value: "not_equals", labelKey: "automation.op_not_equals" },
  { value: "contains", labelKey: "automation.op_contains" },
  { value: "not_contains", labelKey: "automation.op_not_contains" },
  { value: "exists", labelKey: "automation.op_exists" },
  { value: "not_exists", labelKey: "automation.op_not_exists" },
  { value: "gt", labelKey: "automation.op_gt" },
  { value: "lt", labelKey: "automation.op_lt" },
]

export const UPDATE_FIELDS: { value: string; labelKey: string }[] = [
  { value: "name", labelKey: "common.name" },
  { value: "first_name", labelKey: "automation.update_field_first_name" },
  { value: "last_name", labelKey: "automation.update_field_last_name" },
  { value: "email", labelKey: "common.email" },
  { value: "phone", labelKey: "automation.update_field_phone" },
  { value: "language", labelKey: "automation.update_field_language" },
  { value: "country", labelKey: "automation.update_field_country" },
  { value: "notes", labelKey: "automation.update_field_notes" },
]

export const MEDIA_TYPES: { value: string; labelKey: string }[] = [
  { value: "image", labelKey: "automation.media_image" },
  { value: "video", labelKey: "automation.media_video" },
  { value: "document", labelKey: "automation.media_document" },
  { value: "audio", labelKey: "automation.media_audio" },
]

/** Channel names are brand names and stay untranslated. */
export const CHANNELS: { value: string; label: string }[] = [
  { value: "whatsapp", label: "WhatsApp" },
  { value: "messenger", label: "Messenger" },
  { value: "instagram", label: "Instagram" },
  { value: "telegram", label: "Telegram" },
  { value: "sms", label: "SMS" },
]

export const STATUS_BADGE: Record<string, { labelKey: string; className: string }> = {
  active: {
    labelKey: "automation.status_active",
    className:
      "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300 border-transparent",
  },
  paused: {
    labelKey: "automation.status_paused",
    className:
      "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300 border-transparent",
  },
  draft: {
    labelKey: "automation.status_draft",
    className:
      "bg-muted text-muted-foreground border-transparent",
  },
}

/* ─── Node summary (one-line preview on the canvas card) ─────── */

function clip(value: unknown, n = 40): string {
  const s = String(value ?? "").trim()
  if (s === "") return ""
  return s.length > n ? `${s.slice(0, n)}…` : s
}

/** Minimal translate signature so this data module stays free of React. */
export type Translate = (key: string, vars?: Record<string, unknown>) => string

/** Short human summary of a node's config — mirrors summarizeConfig() in Builder.jsx. */
export function summarizeConfig(type: string, d: Record<string, unknown>, t: Translate): string {
  const v = (k: string) => d[k]
  switch (resolveNodeType(type)) {
    case "wait":
      return v("amount") ? `${String(v("amount"))} ${String(v("unit") ?? "minutes")}` : ""
    case "condition":
      return v("field")
        ? `${String(v("field"))} ${String(v("operator") ?? "=")} ${String(v("value") ?? "")}`
        : ""
    case "add_tag":
    case "remove_tag":
      return clip(v("tag"))
    case "send_whatsapp":
    case "send_sms":
      return clip(v("body"))
    case "send_email":
      return clip(v("subject"))
    case "update_contact":
      return v("field") ? `${String(v("field"))} = ${clip(v("value"), 20)}` : ""
    case "add_to_campaign":
      return v("campaign_id") ? t("automation.campaign_ref", { id: String(v("campaign_id")) }) : ""
    case "ai_reply":
    case "run_chatbot":
      return clip(v("prompt") || v("chatbot_id"))
    case "webhook":
      return v("url") ? `${String(v("method") ?? "POST")} ${clip(v("url"), 28)}` : ""
    case "send_template":
      return clip(v("template_name"))
    case "send_media":
      return v("link")
        ? `${String(v("media_type") ?? "image")} · ${clip(v("link"), 24)}`
        : String(v("media_type") ?? "")
    case "send_sequence": {
      const steps = v("steps")
      return Array.isArray(steps) && steps.length ? t("automation.seq_steps", { count: steps.length }) : ""
    }
    case "quick_replies":
    case "list_message":
    case "whatsapp_catalog":
      return clip(v("body"), 30)
    case "ask_question":
      return v("question")
        ? `${clip(v("question"), 28)} → {{${String(v("variable") || "answer")}}}`
        : ""
    case "run_subflow":
      return clip(v("subflow_name") ?? v("automation_uuid"))
    case "assign_agent":
      return v("agent_name")
        ? String(v("agent_name"))
        : v("user_id")
          ? `#${String(v("user_id"))}`
          : t("automation.assign_unassigned")
    case "cta_button":
      return v("display_text")
        ? `${String(v("display_text"))} · ${clip(v("url"), 22)}`
        : clip(v("url"), 28)
    case "send_location":
      return v("name") ? String(v("name")) : v("latitude") ? `${String(v("latitude"))}, ${String(v("longitude"))}` : ""
    case "send_poll":
      return clip(v("question"), 30)
    case "book_appointment":
    case "google_meet":
      return v("start")
        ? `${clip(v("summary"), 18)} · ${String(v("start"))}`
        : clip(v("summary"), 24)
    case "whatsapp_form":
      return v("flow_id") ? `flow ${String(v("flow_id"))}` : ""
    case "woocommerce_product":
    case "shopify_product":
      return v("product_id") ? `#${String(v("product_id"))}` : ""
    case "google_sheets":
      return v("spreadsheet_id")
        ? `${String(v("mode") ?? "append")} · ${clip(v("range"), 18)}`
        : ""
    case "google_docs":
      return clip(v("title"), 28)
    case "google_forms":
      return v("form_id")
        ? `${v("mode") === "read_response" ? "read" : "share"} · ${clip(v("form_id"), 18)}`
        : ""
    default:
      return ""
  }
}

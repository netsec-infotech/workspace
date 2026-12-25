import { z } from "zod"
import { normalizeTriggerType } from "./trigger-types"

/**
 * Trigger types supported by the builder + engine. Reconciled with the bus
 * domain events (see engine.ts EVENT_TRIGGER_MAP): message.received drives
 * inbound_message/message_received/keyword; commerce events map 1:1.
 */
export const TRIGGER_TYPES = [
  "keyword",
  "inbound_message",
  "message_received",
  "contact_created",
  "tag_added",
  "webhook",
  "campaign_sent",
  "form_submitted",
  "order_placed",
  "order_fulfilled",
  "order_cancelled",
  "cart_abandoned",
  "customer_created",
  "lead_stage_changed",
  "lead_qualified",
  "lead_won",
  "lead_lost",
] as const

/**
 * trigger_type input: Laravel's dotted spelling (`message.received`) is accepted
 * and normalised to the port's underscored value before the enum check, so an
 * automation imported from a Laravel database can be re-saved.
 */
const triggerTypeSchema = z.preprocess(
  (v) => (typeof v === "string" ? normalizeTriggerType(v) : v),
  z.enum(TRIGGER_TYPES)
)

/** Canvas coordinates, persisted so the builder reopens with the same layout. */
const positionSchema = z.object({ x: z.number(), y: z.number() })

const nodeSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.string().min(1).max(64),
  position: positionSchema.optional(),
  config: z.record(z.string(), z.unknown()).optional().default({}),
})

const edgeSchema = z.object({
  id: z.string().max(128).optional(),
  from: z.string().min(1).max(64),
  to: z.string().min(1).max(64),
  branch: z.string().max(32).optional().nullable(),
})

// Note: .trim() must come before .min(1) — zod applies it as a transform after
// validation otherwise, so a whitespace-only name would pass and save blank.
export const automationCreateSchema = z.object({
  name: z.string().trim().min(1).max(128),
  trigger_type: triggerTypeSchema.optional().nullable(),
})
export type AutomationCreateInput = z.infer<typeof automationCreateSchema>

export const automationUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(128).optional(),
    status: z.enum(["active", "paused", "draft"]).optional(),
    trigger_type: triggerTypeSchema.optional().nullable(),
    trigger_config: z.record(z.string(), z.unknown()).optional().nullable(),
    nodes: z.array(nodeSchema).optional(),
    edges: z.array(edgeSchema).optional(),
    generate_token: z.boolean().optional(),
    /**
     * Mint a signing secret for a custom webhook platform. The plaintext comes
     * back once on this response; the stored copy is encrypted.
     */
    generate_webhook_secret: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update." })
export type AutomationUpdateInput = z.infer<typeof automationUpdateSchema>

/** Dry-run "Test" request — nodes/edges from the current (possibly unsaved) builder state. */
export const automationTestSchema = z.object({
  nodes: z.array(z.unknown()).optional(),
  edges: z.array(z.unknown()).optional(),
  context: z.record(z.string(), z.unknown()).optional(),
  /** Unsaved trigger selection — applied in-memory only, never persisted. */
  trigger_type: z.string().max(64).optional().nullable(),
  sample_message: z.string().max(1000).optional(),
})
export type AutomationTestInput = z.infer<typeof automationTestSchema>

/** AI workflow generation from a natural-language prompt. */
export const automationGenerateSchema = z.object({
  prompt: z.string().trim().min(3).max(2000),
  /**
   * false (default): return the graph for review on the canvas, save nothing.
   * true: write it onto the automation (index page create-from-prompt flow).
   */
  persist: z.boolean().optional().nullable(),
})
export type AutomationGenerateInput = z.infer<typeof automationGenerateSchema>

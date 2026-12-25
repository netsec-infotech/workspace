import { z } from "zod"

export const replySchema = z.object({
  body: z.string().max(4096).optional().nullable(),
  type: z.enum(["text", "template", "image", "document", "video", "audio"]).optional(),
  payload: z.unknown().optional(),
})

export const assignSchema = z.object({ user_id: z.number().int().nullable() })

export const statusSchema = z.object({
  status: z.enum(["open", "pending", "resolved", "snoozed"]),
})

export const typingSchema = z.object({ is_typing: z.boolean() })

export const handoverSchema = z.object({ mode: z.enum(["human", "bot"]).default("human") })

export const startSchema = z.object({
  contact_id: z.number().int(),
  channel_account_id: z.number().int(),
  body: z.string().max(4096).optional().nullable(),
})

export const labelCreateSchema = z.object({
  name: z.string().min(1).max(64),
  color: z.string().max(16).default("#6366f1"),
})

export const attachLabelSchema = z.object({ label_id: z.number().int() })

export const cannedReplySchema = z.object({
  shortcut: z.string().min(1).max(64),
  body: z.string().min(1).max(4000),
})

export const noteSchema = z.object({ body: z.string().min(1).max(4096) })

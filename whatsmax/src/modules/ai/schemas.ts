import { z } from "zod"

// ---- Providers -------------------------------------------------------------

export const AI_PROVIDERS = ["openai", "anthropic", "gemini"] as const

export const providerUpdateSchema = z.object({
  api_key: z.string().max(512).optional().nullable(),
  default_model_chat: z.string().max(64).optional().nullable(),
  default_model_embed: z.string().max(64).optional().nullable(),
  enabled: z.boolean().optional().default(true),
})
export type ProviderUpdateInput = z.infer<typeof providerUpdateSchema>

// ---- Chatbots --------------------------------------------------------------

export const chatbotCreateSchema = z.object({
  name: z.string().min(1).max(128),
})

export const chatbotUpdateSchema = z.object({
  name: z.string().min(1).max(128),
  ai_kb_id: z.coerce.number().int().optional().nullable(),
  system_prompt: z.string().max(8192).optional().nullable(),
  tone: z.string().max(64).optional().nullable(),
  max_context_chunks: z.coerce.number().int().min(1).max(20).optional(),
  fallback_reply: z.string().max(512).optional().nullable(),
  channels: z.array(z.string()).optional().nullable(),
  enabled: z.boolean().optional().default(true),
})
export type ChatbotUpdateInput = z.infer<typeof chatbotUpdateSchema>

// ---- Knowledge bases -------------------------------------------------------

export const kbCreateSchema = z.object({
  name: z.string().min(1).max(128),
  embedding_model: z.string().max(64).optional(),
  dimensions: z.coerce.number().int().min(1).max(8192).optional(),
})

const faqPairSchema = z.object({
  question: z.string().optional().default(""),
  answer: z.string().optional().default(""),
})

export const documentCreateSchema = z.object({
  source_type: z.enum(["file", "url", "text", "sitemap", "faq"]),
  title: z.string().max(256).optional().nullable(),
  source_ref: z.string().max(512).optional().nullable(),
  // Raw text content (for text source type) or any inline body to ingest.
  text: z.string().optional().nullable(),
  // FAQ pairs (for faq source type), turned into Q/A text on ingest.
  faq: z.array(faqPairSchema).optional().nullable(),
})
export type DocumentCreateInput = z.infer<typeof documentCreateSchema>

// ---- Playground --------------------------------------------------------------

export const chatbotPlaygroundSchema = z.object({
  message: z.string().min(1).max(1000),
  // Optional prior turns replayed to the model (system turns are stripped).
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(8192),
      })
    )
    .max(40)
    .optional()
    .nullable(),
})
export type ChatbotPlaygroundInput = z.infer<typeof chatbotPlaygroundSchema>

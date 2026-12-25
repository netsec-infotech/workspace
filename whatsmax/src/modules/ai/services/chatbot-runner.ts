import type { AiChatbot } from "@prisma/client"
import { prisma } from "@/lib/db"
import { llmChat } from "./llm/gateway"
import type { LlmMessage } from "./llm/providers"
import { retrieve, type RetrievedChunk } from "./rag"

/**
 * Port of app/Modules/AI/Services/ChatbotRunner.php.
 *
 * Pipeline: RAG-retrieve knowledge-base context for the query → build the
 * system prompt (+ recent ecommerce orders
 * for the contact so the bot can answer "where is my order?") → replay the
 * last 20 text/template turns of the conversation → call the LLM. Provider
 * failures fall back to the bot's configured fallback reply.
 *
 * The runner does NOT gate on the `ai_tokens_per_month` plan limit: Laravel
 * applies `limit:ai_tokens_per_month,ai_tokens` to the playground route only
 * (AI/routes/web.php:26), so inbound auto-replies, automation AI nodes and the
 * v1 chat API keep answering once the quota is reached. Usage is still metered
 * by the LLM gateway.
 */

const DEFAULT_SYSTEM_PROMPT = "You are a helpful assistant."
const HISTORY_LIMIT = 20
const REPLY_MAX_TOKENS = 512

export interface RunChatbotOptions {
  workspaceId: number
  /** The inbound message body the bot should reply to. */
  message: string
  conversationId?: number | null
  contactId?: number | null
  /** Exclude this (inbound) message id when loading conversation history. */
  excludeMessageId?: number | null
}

export interface ChatbotApiResult {
  reply: string | null
  tokens_used: number
}

// ---------------------------------------------------------------------------
// Run against a live conversation (ChatbotRunner::run)
// ---------------------------------------------------------------------------

export async function runChatbot(
  bot: AiChatbot,
  opts: RunChatbotOptions
): Promise<string | null> {
  if (!bot.enabled) return null

  const { workspaceId, message } = opts
  const conversationId = opts.conversationId ?? null

  // 1-2. Embed the query + retrieve top-k relevant chunks (rag.retrieve embeds
  // internally via the LLM gateway and falls back to keyword scoring).
  const contextChunks = await retrieveContext(bot, message)

  // 3. Build prompt
  let systemPrompt = bot.system_prompt ?? DEFAULT_SYSTEM_PROMPT
  if (contextChunks.length > 0) {
    systemPrompt +=
      "\n\nRelevant context:\n" +
      contextChunks.map((c) => c.content).join("\n\n---\n\n")
  }

  // Inject the customer's recent orders so the bot can answer "where is my order?".
  // Gated on a connected Ecommerce store.
  const orderSummary = await buildOrderSummary(workspaceId, opts.contactId ?? null)
  if (orderSummary !== null) {
    systemPrompt +=
      "\n\nUse this order information if the customer asks about their order status, shipping, or delivery:\n" +
      orderSummary
  }

  // Load recent conversation turns as context (last 20 messages)
  const history = conversationId
    ? await loadHistory(conversationId, opts.excludeMessageId ?? null)
    : []

  const messages: LlmMessage[] = [
    { role: "system", content: systemPrompt },
    ...history,
    { role: "user", content: message },
  ]

  // 4. Call LLM
  try {
    const response = await llmChat(workspaceId, messages, {
      max_tokens: REPLY_MAX_TOKENS,
      chatbotId: bot.id,
      conversationId,
    })
    return response.text
  } catch {
    // Fallback
    return bot.fallback_reply ?? null
  }
}

// ---------------------------------------------------------------------------
// API-friendly variant (ChatbotRunner::runForApi) — playground / external API
// ---------------------------------------------------------------------------

export async function runChatbotForApi(
  bot: AiChatbot,
  message: string,
  workspaceId: number,
  history: LlmMessage[] = []
): Promise<ChatbotApiResult> {
  // 1-2. Embed the user query + retrieve top-k relevant chunks
  const contextChunks = await retrieveContext(bot, message)

  // 3. Build messages array
  let systemPrompt = bot.system_prompt ?? DEFAULT_SYSTEM_PROMPT
  if (contextChunks.length > 0) {
    systemPrompt +=
      "\n\nRelevant context:\n" +
      contextChunks.map((c) => c.content).join("\n\n---\n\n")
  }

  const messages: LlmMessage[] = [
    { role: "system", content: systemPrompt },
    ...history.filter((h) => h.role !== "system"),
    { role: "user", content: message },
  ]

  // 4. Call LLM
  try {
    const response = await llmChat(workspaceId, messages, {
      max_tokens: REPLY_MAX_TOKENS,
      chatbotId: bot.id,
    })
    return {
      reply: response.text,
      tokens_used: response.promptTokens + response.completionTokens,
    }
  } catch {
    return { reply: bot.fallback_reply ?? null, tokens_used: 0 }
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** RAG retrieval, non-fatal: proceed without context on any failure. */
async function retrieveContext(
  bot: AiChatbot,
  query: string
): Promise<RetrievedChunk[]> {
  if (!bot.ai_kb_id) return []
  try {
    return await retrieve(bot.ai_kb_id, query, bot.max_context_chunks ?? 5)
  } catch {
    // proceed without retrieval
    return []
  }
}

/** Last N text/template turns of the conversation, mapped to LLM roles. */
async function loadHistory(
  conversationId: number,
  excludeMessageId: number | null
): Promise<LlmMessage[]> {
  const rows = await prisma.message.findMany({
    where: {
      conversation_id: conversationId,
      type: { in: ["text", "template"] },
      ...(excludeMessageId ? { id: { not: excludeMessageId } } : {}),
    },
    orderBy: { sent_at: "asc" },
    take: HISTORY_LIMIT,
  })

  const history: LlmMessage[] = []
  for (const m of rows) {
    if (!m.body) continue
    history.push({
      role: m.direction === "out" ? "assistant" : "user",
      content: m.body,
    })
  }
  return history
}

/**
 * Build a short summary of the contact's recent orders, or null when no store
 * is connected / no orders exist (port of ChatbotRunner::orderSummary).
 */
async function buildOrderSummary(
  workspaceId: number,
  contactId: number | null
): Promise<string | null> {
  if (!contactId) return null

  const hasStore = await prisma.ecommerceStore.count({
    where: { workspace_id: workspaceId, status: "connected" },
  })
  if (!hasStore) return null

  const orders = await prisma.ecommerceOrder.findMany({
    where: { workspace_id: workspaceId, contact_id: contactId },
    orderBy: { placed_at: "desc" },
    take: 3,
  })
  if (orders.length === 0) return null

  return orders
    .map((o) => {
      const parts: string[] = [`Order ${o.number || o.external_order_id}`]
      if (o.fulfillment_status) parts.push(`status: ${o.fulfillment_status}`)
      parts.push(`total: ${o.currency ?? ""} ${o.total.toFixed(2)}`.replace("  ", " "))
      if (o.tracking_url) parts.push(`tracking: ${o.tracking_url}`)
      if (o.placed_at) parts.push(`placed: ${o.placed_at.toISOString().slice(0, 10)}`)
      return "- " + parts.join(", ")
    })
    .join("\n")
}

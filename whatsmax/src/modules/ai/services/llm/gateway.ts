import { prisma } from "@/lib/db"
import { trackUsage } from "@/lib/usage"
import { forWorkspace, forWorkspaceEmbed } from "./manager"
import type { LlmChatOpts, LlmChatResult, LlmMessage } from "./providers"

/**
 * Port of app/Modules/AI/Services/LlmGateway.php — the single entry point for
 * LLM calls: resolves the provider, meters `ai_tokens` usage, and records an
 * AiRun row per call (status ok/error).
 */

export interface LlmChatCallOpts extends LlmChatOpts {
  chatbotId?: number | null
  conversationId?: number | null
}

interface AiRunData {
  chatbotId: number | null
  conversationId: number | null
  promptTokens: number
  completionTokens: number
  latencyMs: number
  model: string | null
  status: "ok" | "error"
}

async function recordRun(data: AiRunData, rethrowless = false): Promise<void> {
  const write = prisma.aiRun.create({
    data: {
      chatbot_id: data.chatbotId,
      conversation_id: data.conversationId,
      prompt_tokens: data.promptTokens,
      completion_tokens: data.completionTokens,
      // Laravel's LlmGateway also records 0 — cost computation is not ported.
      cost_cents: 0,
      latency_ms: data.latencyMs,
      model: data.model ? data.model.slice(0, 64) : null,
      status: data.status,
    },
  })
  if (rethrowless) {
    await write.catch((err) =>
      console.warn("[llm] failed to record error AiRun:", err)
    )
    return
  }
  await write
}

/** LlmGateway::chat() — resolve provider, call, meter usage, record the run. */
export async function llmChat(
  workspaceId: number,
  messages: LlmMessage[],
  opts: LlmChatCallOpts = {}
): Promise<LlmChatResult> {
  const { chatbotId = null, conversationId = null, ...chatOpts } = opts
  const provider = await forWorkspace(workspaceId)

  let result: LlmChatResult
  try {
    result = await provider.chat(messages, chatOpts)
  } catch (err) {
    await recordRun(
      {
        chatbotId,
        conversationId,
        promptTokens: 0,
        completionTokens: 0,
        latencyMs: 0,
        model: chatOpts.model ?? null,
        status: "error",
      },
      true
    )
    throw err
  }

  const totalTokens = result.promptTokens + result.completionTokens
  await trackUsage(workspaceId, "ai_tokens", totalTokens)

  await recordRun({
    chatbotId,
    conversationId,
    promptTokens: result.promptTokens,
    completionTokens: result.completionTokens,
    latencyMs: result.latencyMs,
    model: result.model,
    status: "ok",
  })

  console.info("[llm] chat", {
    workspace_id: workspaceId,
    chatbot_id: chatbotId,
    provider: result.provider,
    model: result.model,
    prompt_tokens: result.promptTokens,
    completion_tokens: result.completionTokens,
    latency_ms: result.latencyMs,
  })

  return result
}

/**
 * LlmGateway::embed() — uses the embed-specific provider (skips Anthropic),
 * meters an estimated token count (~4 chars/token) and records an AiRun.
 */
export async function llmEmbed(
  workspaceId: number,
  texts: string[]
): Promise<number[][]> {
  const provider = await forWorkspaceEmbed(workspaceId)

  let embeddings: number[][]
  try {
    embeddings = await provider.embed(texts)
  } catch (err) {
    await recordRun(
      {
        chatbotId: null,
        conversationId: null,
        promptTokens: 0,
        completionTokens: 0,
        latencyMs: 0,
        model: "embed",
        status: "error",
      },
      true
    )
    throw err
  }

  const tokenEstimate = texts.reduce(
    (sum, t) => sum + Math.ceil(t.length / 4),
    0
  )
  await trackUsage(workspaceId, "ai_tokens", tokenEstimate)

  await recordRun({
    chatbotId: null,
    conversationId: null,
    promptTokens: tokenEstimate,
    completionTokens: 0,
    latencyMs: 0,
    model: "embed",
    status: "ok",
  })

  return embeddings
}

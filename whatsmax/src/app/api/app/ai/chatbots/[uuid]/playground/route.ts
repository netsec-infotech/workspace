import { prisma } from "@/lib/db"
import { handler, parseBody, ok, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { enforceLimit } from "@/lib/usage"
import { chatbotPlaygroundSchema } from "@/modules/ai/schemas"
import { runChatbotForApi } from "@/modules/ai/services/chatbot-runner"
import type { LlmMessage } from "@/modules/ai/services/llm/providers"

type Ctx = { params: Promise<{ uuid: string }> }

/**
 * POST /api/app/ai/chatbots/[uuid]/playground — port of
 * AiChatbotController::playground(): run the chatbot against a plain text
 * message (+ optional prior turns) without persisting a conversation.
 *
 * This is the only AI route gated by `limit:ai_tokens_per_month,ai_tokens`
 * (AI/routes/web.php:26) — 402 when the plan quota is exhausted. A disabled
 * bot is not run at all (ChatbotRunner::run returns null) and provider failures
 * degrade the same way: `reply ?? fallback_reply ?? 'No response.'`.
 */
export const POST = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params

  const chatbot = await prisma.aiChatbot.findFirst({
    where: { uuid, workspace_id: workspaceId },
  })
  if (!chatbot) throw notFound("Chatbot not found.")

  await enforceLimit(workspaceId, "ai_tokens_per_month", "ai_tokens")

  const body = await parseBody(req, chatbotPlaygroundSchema)
  const history: LlmMessage[] = (body.history ?? []).map((h) => ({
    role: h.role,
    content: h.content,
  }))

  // Disabled bot → no LLM call, straight to the fallback reply.
  const result = chatbot.enabled
    ? await runChatbotForApi(chatbot, body.message, workspaceId, history)
    : { reply: null, tokens_used: 0 }

  return ok({
    reply: result.reply ?? chatbot.fallback_reply ?? "No response.",
    tokens_used: result.tokens_used,
  })
})

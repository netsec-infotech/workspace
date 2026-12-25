import { prisma } from "@/lib/db"
import { handler, parseBody, ok, notFound, numericParam } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { guardDemo } from "@/lib/demo"
import { runChatbotForApi } from "@/modules/ai/services/chatbot-runner"
import type { LlmMessage } from "@/modules/ai/services/llm/providers"
import { chatSchema } from "../../../../_lib/schemas"

type Ctx = { params: Promise<{ id: string }> }

/** POST /api/v1/ai/chatbots/{id}/chat — stateless chatbot invocation (RAG + LLM). */
export const POST = handler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req, "ai:write")
  guardDemo() // routes/api.php: the v1 group runs the `demo` middleware
  const { id } = await ctx.params

  const bot = await prisma.aiChatbot.findFirst({
    where: { id: numericParam(id, "Chatbot"), workspace_id: workspaceId },
  })
  if (!bot) throw notFound("Chatbot not found.")

  const data = await parseBody(req, chatSchema)
  const history: LlmMessage[] = (data.history ?? []).map((h) => ({ role: h.role, content: h.content }))

  const result = await runChatbotForApi(bot, data.message, workspaceId, history)
  return ok(result)
})

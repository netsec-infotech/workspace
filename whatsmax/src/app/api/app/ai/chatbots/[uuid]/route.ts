import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, notFound, fail } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { chatbotUpdateSchema } from "@/modules/ai/schemas"

type Ctx = { params: Promise<{ uuid: string }> }

async function find(workspaceId: number, uuid: string) {
  const chatbot = await prisma.aiChatbot.findFirst({
    where: { uuid, workspace_id: workspaceId },
  })
  if (!chatbot) throw notFound("Chatbot not found.")
  return chatbot
}

export const GET = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const chatbot = await find(workspaceId, uuid)
  return ok(chatbot)
})

export const PUT = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const chatbot = await find(workspaceId, uuid)
  const body = await parseBody(req, chatbotUpdateSchema)

  // A linked knowledge base must belong to this workspace.
  if (body.ai_kb_id) {
    const kb = await prisma.aiKnowledgeBase.findFirst({
      where: { id: body.ai_kb_id, workspace_id: workspaceId },
    })
    if (!kb) return fail("Selected knowledge base is invalid.", 422)
  }

  const updated = await prisma.aiChatbot.update({
    where: { id: chatbot.id },
    data: {
      name: body.name,
      ai_kb_id: body.ai_kb_id ?? null,
      system_prompt: body.system_prompt ?? null,
      tone: body.tone ?? chatbot.tone,
      max_context_chunks: body.max_context_chunks ?? chatbot.max_context_chunks,
      fallback_reply: body.fallback_reply ?? null,
      channels: (body.channels ?? undefined) as Prisma.InputJsonValue | undefined,
      enabled: body.enabled ?? chatbot.enabled,
    },
  })
  return ok(updated)
})

export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const chatbot = await find(workspaceId, uuid)
  await prisma.aiChatbot.delete({ where: { id: chatbot.id } })
  return noContent()
})

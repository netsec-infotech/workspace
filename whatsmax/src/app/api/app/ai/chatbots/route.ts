import { randomUUID } from "crypto"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { chatbotCreateSchema } from "@/modules/ai/schemas"

export const GET = handler(async () => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const chatbots = await prisma.aiChatbot.findMany({
    where: { workspace_id: workspaceId },
    orderBy: { id: "desc" },
  })
  return ok({ data: chatbots })
})

export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const body = await parseBody(req, chatbotCreateSchema)
  const chatbot = await prisma.aiChatbot.create({
    data: {
      uuid: randomUUID(),
      workspace_id: workspaceId,
      name: body.name,
    },
  })
  return created(chatbot)
})

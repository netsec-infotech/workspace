import type { Prisma } from "@prisma/client"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, notFound, forbidden, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"

type Ctx = { params: Promise<{ id: string }> }

const patchSchema = z.object({
  chatbot_id: z.number().int().nullable(),
})

/**
 * Assign / unassign an AI chatbot to a connected channel account.
 * Mirrors InboxSetupController::assignChatbot — the chatbot id is merged into
 * channel_account.meta_json as `ai_chatbot_id` (removed when null).
 */
export const PATCH = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Channel account")
  const { chatbot_id } = await parseBody(req, patchSchema)

  const account = await prisma.channelAccount.findFirst({
    where: { id, workspace_id: workspaceId },
    select: { id: true, meta_json: true },
  })
  if (!account) throw notFound("Channel account not found.")

  if (chatbot_id !== null) {
    const exists = await prisma.aiChatbot.count({
      where: { id: chatbot_id, workspace_id: workspaceId, enabled: true },
    })
    if (exists === 0) throw forbidden("Chatbot not found or not enabled.")
  }

  const meta = { ...((account.meta_json as Record<string, unknown> | null) ?? {}) }
  if (chatbot_id === null) {
    delete meta.ai_chatbot_id
  } else {
    meta.ai_chatbot_id = chatbot_id
  }

  await prisma.channelAccount.update({
    where: { id },
    data: { meta_json: meta as Prisma.InputJsonValue },
  })

  return ok({ id, ai_chatbot_id: chatbot_id })
})

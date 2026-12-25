import { z } from "zod"
import { handler, parseQuery, ok } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { listConversations } from "@/modules/inbox/services/inbox-service"
import { maskContact, maskMessage } from "@/lib/demo"

const querySchema = z.object({
  folder: z.string().optional(),
  channel: z.string().optional(),
  account_id: z.coerce.number().int().optional(),
  label: z.coerce.number().int().optional(),
  page: z.coerce.number().int().min(1).optional(),
})

export const GET = handler(async (req) => {
  const user = await requireUser()
  const workspaceId = await requireWorkspaceId()
  const q = parseQuery(req, querySchema)
  const result = await listConversations(
    workspaceId,
    { folder: q.folder, channel: q.channel, account_id: q.account_id, label: q.label },
    user.id,
    q.page ?? 1
  )
  // Contact::demoMask / Message::demoMask — Laravel masks these in the model,
  // so the conversation list is masked wherever it is serialized.
  return ok({
    ...result,
    data: result.data.map((c) => ({
      ...c,
      contact: c.contact ? maskContact(c.contact) : c.contact,
      messages: c.messages.map((m) => maskMessage(m)),
    })),
  })
})

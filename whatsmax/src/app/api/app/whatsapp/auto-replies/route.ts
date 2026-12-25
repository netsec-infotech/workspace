import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { autoReplySchema } from "@/modules/whatsapp/schemas"

/** Mirrors WhatsappAutoReplyController@index — `orderBy('priority')` = evaluation order. */
export const GET = handler(async () => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const replies = await prisma.whatsappAutoReply.findMany({
    where: { workspace_id: workspaceId },
    orderBy: [{ priority: "asc" }, { id: "asc" }],
  })
  return ok(replies)
})

/** Mirrors WhatsappAutoReplyController@store. */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, autoReplySchema)
  const reply = await prisma.whatsappAutoReply.create({
    data: {
      workspace_id: workspaceId,
      trigger_type: data.trigger_type,
      match_mode: data.match_mode,
      keywords: (data.keywords ?? []) as never,
      schedule_json: (data.schedule_json ?? undefined) as never,
      response_kind: data.response_kind,
      payload_json: (data.payload_json ?? { text: data.reply_text ?? "" }) as never,
      enabled: data.enabled,
      priority: data.priority,
    },
  })
  return created(reply)
})

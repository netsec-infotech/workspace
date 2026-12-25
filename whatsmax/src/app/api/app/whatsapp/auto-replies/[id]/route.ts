import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail, noContent, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { autoReplyUpdateSchema, isValidAutoReplyRegex } from "@/modules/whatsapp/schemas"

type Ctx = { params: Promise<{ id: string }> }

async function find(workspaceId: number, id: number) {
  const reply = await prisma.whatsappAutoReply.findFirst({
    where: { id, workspace_id: workspaceId },
  })
  if (!reply) throw notFound("Auto-reply not found.")
  return reply
}

/**
 * Mirrors WhatsappAutoReplyController@update — a PARTIAL update: only the keys
 * present in the body are written, so the inline `{ enabled }` toggle (and any
 * edit) can never wipe a template/media payload or a schedule.
 */
export const PUT = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Auto reply")
  const existing = await find(workspaceId, id)
  const data = await parseBody(req, autoReplyUpdateSchema)

  // Regex validation against the EFFECTIVE rule (body merged over the stored row),
  // so changing only match_mode or only keywords is still checked.
  const matchMode = data.match_mode ?? existing.match_mode
  if (matchMode === "regex" && (data.match_mode !== undefined || data.keywords !== undefined)) {
    const keywords =
      data.keywords !== undefined
        ? (data.keywords ?? [])
        : Array.isArray(existing.keywords)
          ? (existing.keywords as unknown[]).map(String)
          : []
    const bad = keywords.find((kw) => !isValidAutoReplyRegex(kw))
    if (bad !== undefined) {
      return fail("Validation failed.", 422, {
        errors: { keywords: [`Invalid regular expression pattern: ${bad}`] },
      })
    }
  }

  const patch: Prisma.WhatsappAutoReplyUpdateInput = {}
  if (data.trigger_type !== undefined) patch.trigger_type = data.trigger_type
  if (data.match_mode !== undefined) patch.match_mode = data.match_mode
  if (data.keywords !== undefined) patch.keywords = (data.keywords ?? []) as never
  if (data.schedule_json !== undefined) {
    patch.schedule_json = data.schedule_json === null ? Prisma.DbNull : (data.schedule_json as never)
  }
  if (data.response_kind !== undefined) patch.response_kind = data.response_kind
  if (data.payload_json !== undefined) patch.payload_json = data.payload_json as never
  else if (data.reply_text !== undefined) patch.payload_json = { text: data.reply_text } as never
  if (data.enabled !== undefined) patch.enabled = data.enabled
  if (data.priority !== undefined) patch.priority = data.priority

  const reply = await prisma.whatsappAutoReply.update({ where: { id }, data: patch })
  return ok(reply)
})

export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Auto reply")
  await find(workspaceId, id)
  await prisma.whatsappAutoReply.delete({ where: { id } })
  return noContent()
})

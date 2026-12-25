import { prisma } from "@/lib/db"
import { Prisma } from "@prisma/client"
import { handler, parseBody, ok, fail, noContent, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { cannedReplySchema } from "@/modules/inbox/schemas"

type Ctx = { params: Promise<{ id: string }> }

async function findReply(workspaceId: number, id: number) {
  const reply = await prisma.inboxCannedReply.findFirst({
    where: { id, workspace_id: workspaceId },
  })
  if (!reply) throw notFound("Canned reply not found.")
  return reply
}

export const PUT = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Canned reply")
  await findReply(workspaceId, id)
  const data = await parseBody(req, cannedReplySchema)
  // Rule::unique('inbox_canned_replies')->where('workspace_id')->ignore($id) → 422.
  const duplicate = () =>
    fail("A canned reply with this shortcut already exists.", 422, {
      errors: { shortcut: ["The shortcut has already been taken."] },
    })
  const clash = await prisma.inboxCannedReply.findFirst({
    where: { workspace_id: workspaceId, shortcut: data.shortcut, NOT: { id } },
    select: { id: true },
  })
  if (clash) return duplicate()
  try {
    const reply = await prisma.inboxCannedReply.update({
      where: { id },
      data: { shortcut: data.shortcut, body: data.body },
    })
    return ok(reply)
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return duplicate()
    throw e
  }
})

export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Canned reply")
  await findReply(workspaceId, id)
  await prisma.inboxCannedReply.delete({ where: { id } })
  return noContent()
})

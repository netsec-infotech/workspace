import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created, fail } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { cannedReplySchema } from "@/modules/inbox/schemas"

export const GET = handler(async () => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const replies = await prisma.inboxCannedReply.findMany({
    where: { workspace_id: workspaceId },
    orderBy: { shortcut: "asc" },
  })
  return ok(replies)
})

export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, cannedReplySchema)
  try {
    const reply = await prisma.inboxCannedReply.create({
      data: { workspace_id: workspaceId, shortcut: data.shortcut, body: data.body },
    })
    return created(reply)
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return fail("This shortcut is already in use.", 422)
    }
    throw e
  }
})

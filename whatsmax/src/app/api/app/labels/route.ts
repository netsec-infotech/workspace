import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created, fail } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { labelCreateSchema } from "@/modules/inbox/schemas"

export const GET = handler(async () => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const labels = await prisma.inboxLabel.findMany({
    where: { workspace_id: workspaceId },
    orderBy: { name: "asc" },
  })
  return ok(labels)
})

export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, labelCreateSchema)
  try {
    const label = await prisma.inboxLabel.create({
      data: { workspace_id: workspaceId, name: data.name, color: data.color },
    })
    return created(label)
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return fail("A label with this name already exists.", 422)
    }
    throw e
  }
})

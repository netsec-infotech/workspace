import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created, fail } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { tagCreateSchema } from "@/modules/shared/schemas"

export const GET = handler(async () => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const tags = await prisma.contactTag.findMany({
    where: { workspace_id: workspaceId },
    orderBy: { name: "asc" },
    include: { _count: { select: { contactPivots: true } } },
  })
  return ok(tags)
})

export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, tagCreateSchema)
  try {
    const tag = await prisma.contactTag.create({
      data: { workspace_id: workspaceId, name: data.name, color: data.color },
    })
    return created(tag)
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return fail("A tag with this name already exists.", 422, {
        errors: { name: ["A tag with this name already exists."] },
      })
    }
    throw e
  }
})

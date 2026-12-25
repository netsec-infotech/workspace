import { Prisma } from "@prisma/client"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, fail, noContent, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"

/**
 * Rename/recolor or delete a contact tag. Deleting a tag detaches it from all
 * contacts (pivot rows removed) — mirrors the Laravel tag destroy behavior.
 */

type Ctx = { params: Promise<{ id: string }> }

const updateSchema = z.object({
  name: z.string().min(1).max(64).optional(),
  color: z.string().max(16).optional(),
})

async function findTag(workspaceId: number, id: string) {
  const numId = Number(id)
  if (!Number.isInteger(numId)) throw notFound()
  const tag = await prisma.contactTag.findFirst({
    where: { id: numId, workspace_id: workspaceId },
  })
  if (!tag) throw notFound("Tag not found.")
  return tag
}

export const PUT = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params
  const tag = await findTag(workspaceId, id)
  const body = await parseBody(req, updateSchema)

  try {
    const updated = await prisma.contactTag.update({
      where: { id: tag.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.color !== undefined ? { color: body.color } : {}),
      },
      include: { _count: { select: { contactPivots: true } } },
    })
    return ok(updated)
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return fail("A tag with this name already exists.", 422, {
        errors: { name: ["A tag with this name already exists."] },
      })
    }
    throw e
  }
})

export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { id } = await ctx.params
  const tag = await findTag(workspaceId, id)

  // Detach from all contacts, then delete the tag itself.
  await prisma.contactTagPivot.deleteMany({ where: { tag_id: tag.id } })
  await prisma.contactTag.delete({ where: { id: tag.id } })
  return noContent()
})

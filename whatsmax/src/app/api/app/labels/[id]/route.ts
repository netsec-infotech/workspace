import { prisma } from "@/lib/db"
import { Prisma } from "@prisma/client"
import { handler, parseBody, ok, fail, noContent, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { labelCreateSchema } from "@/modules/inbox/schemas"

type Ctx = { params: Promise<{ id: string }> }

async function findLabel(workspaceId: number, id: number) {
  const label = await prisma.inboxLabel.findFirst({ where: { id, workspace_id: workspaceId } })
  if (!label) throw notFound("Label not found.")
  return label
}

export const PUT = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Label")
  await findLabel(workspaceId, id)
  const data = await parseBody(req, labelCreateSchema)
  // Rule::unique('inbox_labels')->where('workspace_id')->ignore($label->id) → 422.
  const duplicate = () =>
    fail("A label with this name already exists.", 422, {
      errors: { name: ["The name has already been taken."] },
    })
  const clash = await prisma.inboxLabel.findFirst({
    where: { workspace_id: workspaceId, name: data.name, NOT: { id } },
    select: { id: true },
  })
  if (clash) return duplicate()
  try {
    const label = await prisma.inboxLabel.update({
      where: { id },
      data: { name: data.name, color: data.color },
    })
    return ok(label)
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return duplicate()
    throw e
  }
})

export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Label")
  await findLabel(workspaceId, id)
  await prisma.inboxLabelConversation.deleteMany({ where: { label_id: id } })
  await prisma.inboxLabel.delete({ where: { id } })
  return noContent()
})

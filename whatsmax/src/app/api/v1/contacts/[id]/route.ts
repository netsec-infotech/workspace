import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { serializeContact } from "../../_lib/resources"
import { v1Handler, parseInput, apiError, idParam } from "../../_lib/http"
import { contactUpdateSchema } from "../../_lib/schemas"

const CONTACT_INCLUDE = { tagPivots: { include: { tag: true } } }
type Ctx = { params: Promise<{ id: string }> }

async function findContact(workspaceId: number, id: string) {
  return prisma.contact.findFirst({
    where: { id: idParam(id, "Contact"), workspace_id: workspaceId, deleted_at: null },
    include: CONTACT_INCLUDE,
  })
}

/** GET /api/v1/contacts/{id} */
export const GET = v1Handler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req, "contacts:read")
  const { id } = await ctx.params
  const contact = await findContact(workspaceId, id)
  if (!contact) throw apiError(404, "Contact not found.")
  return ok({ data: await serializeContact(contact) })
})

/** PATCH /api/v1/contacts/{id} */
export const PATCH = v1Handler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req, "contacts:write")
  guardDemo()
  const { id } = await ctx.params
  const existing = await prisma.contact.findFirst({
    where: { id: idParam(id, "Contact"), workspace_id: workspaceId, deleted_at: null },
  })
  if (!existing) throw apiError(404, "Contact not found.")

  const data = await parseInput(req, contactUpdateSchema)
  const patch: Prisma.ContactUpdateInput = {}
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) (patch as Record<string, unknown>)[k] = v
  }

  const contact = await prisma.contact.update({
    where: { id: existing.id },
    data: patch,
    include: CONTACT_INCLUDE,
  })
  return ok({ data: await serializeContact(contact) })
})

/** DELETE /api/v1/contacts/{id} — soft delete. */
export const DELETE = v1Handler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req, "contacts:write")
  guardDemo()
  const { id } = await ctx.params
  const existing = await prisma.contact.findFirst({
    where: { id: idParam(id, "Contact"), workspace_id: workspaceId, deleted_at: null },
  })
  if (!existing) throw apiError(404, "Contact not found.")
  await prisma.contact.update({ where: { id: existing.id }, data: { deleted_at: new Date() } })
  return ok({ ok: true })
})

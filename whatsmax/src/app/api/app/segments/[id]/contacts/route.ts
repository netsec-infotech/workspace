import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, parseQuery, ok, notFound, forbidden, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo, maskContact } from "@/lib/demo"
import { attachContactsSchema } from "@/modules/shared/schemas"
import { recountSegments } from "@/modules/shared/services/contact-service"

type Ctx = { params: Promise<{ id: string }> }

async function findStaticSegment(workspaceId: number, id: number) {
  const segment = await prisma.segment.findFirst({ where: { id, workspace_id: workspaceId } })
  if (!segment) throw notFound("Segment not found.")
  if (segment.type !== "static") {
    throw forbidden("Members of a dynamic segment are managed by its rules.")
  }
  return segment
}

const listQuery = z.object({ search: z.string().optional() })

const contactSelect = {
  id: true,
  uuid: true,
  first_name: true,
  last_name: true,
  phone_e164: true,
  email: true,
  avatar: true,
} as const

/**
 * GET /api/app/segments/[id]/contacts — segment members plus a searchable pool
 * of workspace contacts not yet in the segment (max 50).
 * Ports SegmentController::manageContacts().
 */
export const GET = handler(async (req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Segment")
  const segment = await findStaticSegment(workspaceId, id)
  const { search } = parseQuery(req, listQuery)

  const [members, available] = await Promise.all([
    prisma.contact.findMany({
      where: {
        workspace_id: workspaceId,
        deleted_at: null,
        segmentPivots: { some: { segment_id: id } },
      },
      orderBy: { first_name: "asc" },
      select: contactSelect,
    }),
    prisma.contact.findMany({
      where: {
        workspace_id: workspaceId,
        deleted_at: null,
        segmentPivots: { none: { segment_id: id } },
        ...(search
          ? {
              OR: [
                { first_name: { contains: search } },
                { last_name: { contains: search } },
                { phone_e164: { contains: search } },
                { email: { contains: search } },
              ],
            }
          : {}),
      },
      orderBy: { first_name: "asc" },
      take: 50,
      select: contactSelect,
    }),
  ])

  return ok({
    segment: {
      id: segment.id,
      name: segment.name,
      type: segment.type,
      contact_count: segment.contact_count,
    },
    // Contact::demoMask — both lists carry names, phones and emails.
    members: members.map((c) => maskContact(c)),
    available: available.map((c) => maskContact(c)),
  })
})

export const POST = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Segment")
  await findStaticSegment(workspaceId, id)
  const { contact_ids } = await parseBody(req, attachContactsSchema)

  // Only attach contacts that belong to this workspace.
  const valid = await prisma.contact.findMany({
    where: { id: { in: contact_ids }, workspace_id: workspaceId, deleted_at: null },
    select: { id: true },
  })
  await prisma.segmentContact.createMany({
    data: valid.map((c) => ({ segment_id: id, contact_id: c.id })),
    skipDuplicates: true,
  })
  await recountSegments([id])
  return ok({ attached: valid.length })
})

export const DELETE = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Segment")
  await findStaticSegment(workspaceId, id)
  const { contact_ids } = await parseBody(req, attachContactsSchema)

  await prisma.segmentContact.deleteMany({
    where: { segment_id: id, contact_id: { in: contact_ids } },
  })
  await recountSegments([id])
  return ok({ detached: contact_ids.length })
})

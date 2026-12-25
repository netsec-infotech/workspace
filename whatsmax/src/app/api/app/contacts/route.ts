import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, parseQuery, ok, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo, maskContact } from "@/lib/demo"
import { contactCreateSchema } from "@/modules/shared/schemas"
import {
  listContacts,
  upsertContact,
  attachContactSegments,
  attachContactTags,
  assertStaticSegments,
} from "@/modules/shared/services/contact-service"

const querySchema = z.object({
  search: z.string().optional(),
  tag: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
  perPage: z.coerce.number().int().min(1).max(100).optional(),
})

export const GET = handler(async (req) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const q = parseQuery(req, querySchema)
  const result = await listContacts(workspaceId, q)
  // Contact::demoMask — Laravel masks in the model, so every JSON response is
  // masked; the port masks where the rows are serialized.
  return ok({ ...result, data: result.data.map((c) => maskContact(c)) })
})

export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const body = await parseBody(req, contactCreateSchema)
  const { segment_ids, tag_names, ...data } = body
  const segmentIds = await assertStaticSegments(workspaceId, segment_ids ?? [])

  const contact = await upsertContact(workspaceId, { ...data, source: "manual" })
  // syncWithoutDetaching (ContactController::store): saving an EXISTING contact
  // through the add form must not drop its other segments / tags.
  if (segmentIds.length) await attachContactSegments(workspaceId, contact.id, segmentIds)
  if (tag_names?.length) await attachContactTags(workspaceId, contact.id, tag_names)

  const full = await prisma.contact.findUnique({
    where: { id: contact.id },
    include: {
      tagPivots: { include: { tag: true } },
      segmentPivots: { include: { segment: { select: { id: true, name: true, type: true } } } },
    },
  })
  return created(full)
})

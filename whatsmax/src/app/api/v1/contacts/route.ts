import { randomUUID } from "crypto"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { ok, created } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { serializeContact } from "../_lib/resources"
import { v1Handler, parseInput } from "../_lib/http"
import { cursorCollection, decodeCursor, requestPath, sliceCursorPage } from "../_lib/pagination"
import { contactCreateSchema } from "../_lib/schemas"

const CONTACT_INCLUDE = { tagPivots: { include: { tag: true } } }

/** GET /api/v1/contacts — cursor-paginated; filterable by search / segment_id / tag / opt_in_whatsapp. */
export const GET = v1Handler(async (req) => {
  const { workspaceId } = await requireBearer(req, "contacts:read")
  const sp = new URL(req.url).searchParams
  const perPage = 25

  const where: Prisma.ContactWhereInput = { workspace_id: workspaceId, deleted_at: null }
  const search = sp.get("search")
  if (search) {
    where.OR = [
      { first_name: { contains: search } },
      { last_name: { contains: search } },
      { email: { contains: search } },
      { phone_e164: { contains: search } },
    ]
  }
  const segmentId = sp.get("segment_id")
  if (segmentId) where.segmentPivots = { some: { segment_id: Number(segmentId) } }
  const tag = sp.get("tag")
  if (tag) where.tagPivots = { some: { tag: { name: tag } } }
  const optIn = sp.get("opt_in_whatsapp")
  if (optIn !== null) where.opt_in_whatsapp = optIn === "true" || optIn === "1"

  // cursorPaginate(25) on `latest('id')` — ContactApiController@index.
  const cursor = decodeCursor(sp.get("cursor"))
  const cursorId = Number(cursor?.params.id)
  const backwards = cursor !== null && !cursor.next
  const conditions: Prisma.ContactWhereInput[] = [where]
  if (cursor && Number.isInteger(cursorId)) {
    conditions.push({ id: backwards ? { gt: cursorId } : { lt: cursorId } })
  }

  const rows = await prisma.contact.findMany({
    where: { AND: conditions },
    include: CONTACT_INCLUDE,
    orderBy: { id: backwards ? "asc" : "desc" },
    take: perPage + 1,
  })
  const page = sliceCursorPage(rows, perPage, cursor, (c) => ({ id: c.id }))

  return ok(
    cursorCollection(await Promise.all(page.items.map(serializeContact)), {
      path: requestPath(req),
      perPage,
      nextCursor: page.nextCursor,
      prevCursor: page.prevCursor,
    })
  )
})

/** POST /api/v1/contacts — create a contact. */
export const POST = v1Handler(async (req) => {
  const { workspaceId } = await requireBearer(req, "contacts:write")
  guardDemo()
  const data = await parseInput(req, contactCreateSchema)

  const contact = await prisma.contact.create({
    data: {
      uuid: randomUUID(),
      workspace_id: workspaceId,
      phone_e164: data.phone_e164 ?? null,
      email: data.email ?? null,
      first_name: data.first_name ?? null,
      last_name: data.last_name ?? null,
      country: data.country ?? null,
      language: data.language ?? null,
      opt_in_whatsapp: data.opt_in_whatsapp ?? false,
      opt_in_sms: data.opt_in_sms ?? false,
      opt_in_email: data.opt_in_email ?? true,
      custom_fields: (data.custom_fields ?? undefined) as Prisma.InputJsonValue,
      source: data.source ?? null,
    },
    include: CONTACT_INCLUDE,
  })

  return created({ data: await serializeContact(contact) })
})

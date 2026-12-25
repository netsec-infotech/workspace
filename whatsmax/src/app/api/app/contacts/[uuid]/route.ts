import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, notFound, HttpError } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo, maskContact, maskMessage } from "@/lib/demo"
import { contactUpdateSchema } from "@/modules/shared/schemas"
import {
  syncContactSegments,
  syncContactTags,
  assertStaticSegments,
} from "@/modules/shared/services/contact-service"

type Ctx = { params: Promise<{ uuid: string }> }

async function findContact(workspaceId: number, uuid: string) {
  const contact = await prisma.contact.findFirst({
    where: { uuid, workspace_id: workspaceId, deleted_at: null },
  })
  if (!contact) throw notFound("Contact not found.")
  return contact
}

export const GET = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const contact = await prisma.contact.findFirst({
    where: { uuid, workspace_id: workspaceId, deleted_at: null },
    include: {
      tagPivots: { include: { tag: true } },
      segmentPivots: { include: { segment: true } },
      conversations: {
        orderBy: { last_message_at: "desc" },
        take: 10,
        include: { messages: { orderBy: { sent_at: "desc" }, take: 5 } },
      },
    },
  })
  if (!contact) throw notFound("Contact not found.")
  // Contact::demoMask + Message::demoMask on the embedded thread previews.
  return ok({
    ...maskContact(contact),
    conversations: contact.conversations.map((c) => ({
      ...c,
      messages: c.messages.map((m) => maskMessage(m)),
    })),
  })
})

export const PUT = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const contact = await findContact(workspaceId, uuid)

  const body = await parseBody(req, contactUpdateSchema)
  const { segment_ids, tag_names, custom_fields, email, phone_e164, ...rest } = body
  const segmentIds =
    segment_ids === undefined || segment_ids === null
      ? null
      : await assertStaticSegments(workspaceId, segment_ids)

  // Port extension (Laravel's update ignores phone). A number already owned by
  // another contact — soft-deleted ones included, the unique index spans them —
  // is a validation error, never an unhandled P2002.
  const phone = phone_e164 === undefined ? undefined : phone_e164?.trim() || null
  const phoneTaken = () => {
    const message = "Another contact already uses this phone number."
    return new HttpError(422, message, { errors: { phone_e164: [message] } })
  }
  if (phone && phone !== contact.phone_e164) {
    const clash = await prisma.contact.findFirst({
      where: { workspace_id: workspaceId, phone_e164: phone, id: { not: contact.id } },
      select: { id: true },
    })
    if (clash) throw phoneTaken()
  }

  try {
    await prisma.contact.update({
      where: { id: contact.id },
      data: {
        ...rest,
        ...(phone !== undefined ? { phone_e164: phone } : {}),
        ...(email !== undefined ? { email: email ? email.toLowerCase() : null } : {}),
        ...(custom_fields !== undefined
          ? { custom_fields: (custom_fields ?? undefined) as never }
          : {}),
      },
    })
  } catch (err) {
    if ((err as { code?: string })?.code === "P2002") throw phoneTaken()
    throw err
  }

  // null/absent segment_ids = leave memberships alone (ContactController::update).
  if (segmentIds !== null) await syncContactSegments(workspaceId, contact.id, segmentIds)
  if (tag_names !== undefined && tag_names !== null) {
    await syncContactTags(workspaceId, contact.id, tag_names)
  }

  const updated = await prisma.contact.findUnique({
    where: { id: contact.id },
    include: {
      tagPivots: { include: { tag: true } },
      segmentPivots: { include: { segment: { select: { id: true, name: true, type: true } } } },
    },
  })
  return ok(updated)
})

export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const contact = await findContact(workspaceId, uuid)
  await prisma.contact.update({
    where: { id: contact.id },
    data: { deleted_at: new Date() },
  })
  return noContent()
})

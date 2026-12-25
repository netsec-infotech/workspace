import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { isDemo, maskName, maskPhone, maskEmail, maskArrayValues } from "@/lib/demo"
import { avatarUrl } from "@/modules/shared/services/contact-service"
import { iso } from "../../../_lib/resources"
import { mobileHandler, abortError, idParam } from "../../../_lib/http"

type Ctx = { params: Promise<{ id: string }> }

/** GET /api/v1/mobile/contacts/{id} — contact profile + recent conversations. */
export const GET = mobileHandler(async (req, ctx: Ctx) => {
  const { workspaceId } = await requireBearer(req)
  const { id } = await ctx.params
  const demo = isDemo()

  const contact = await prisma.contact.findFirst({
    where: { id: idParam(id, "Contact"), workspace_id: workspaceId, deleted_at: null },
  })
  if (!contact) throw abortError(404, "Contact not found.")

  const conversations = await prisma.conversation.findMany({
    where: { contact_id: contact.id, workspace_id: workspaceId },
    include: { channelAccount: { select: { channel: true } } },
    orderBy: { last_message_at: "desc" },
    take: 10,
  })

  const fullName = [contact.first_name, contact.last_name].filter(Boolean).join(" ").trim() || null
  const custom = (contact.custom_fields ?? {}) as Record<string, unknown>
  // Demo::maskArrayValues — every scalar redacted, not just the strings.
  const maskedCustom = demo ? maskArrayValues(custom) : custom

  return ok({
    id: contact.id,
    name: demo ? maskName(fullName) : fullName,
    phone: demo ? maskPhone(contact.phone_e164) : contact.phone_e164,
    email: demo ? maskEmail(contact.email) : contact.email,
    avatar: demo ? null : await avatarUrl(contact.avatar),
    custom_fields: maskedCustom,
    created_at: iso(contact.created_at),
    conversations: conversations.map((c) => ({
      id: c.id,
      uuid: c.uuid,
      status: c.status,
      channel: c.channelAccount?.channel ?? null,
      last_message_at: iso(c.last_message_at),
      unread_count: c.unread_count,
    })),
  })
})

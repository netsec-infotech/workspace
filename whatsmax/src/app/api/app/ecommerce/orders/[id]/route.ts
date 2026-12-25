import { prisma } from "@/lib/db"
import { handler, ok, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { maskName, maskEmail, maskPhone } from "@/lib/demo"

type Ctx = { params: Promise<{ id: string }> }

export const GET = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Order")
  const order = await prisma.ecommerceOrder.findFirst({
    where: { id, workspace_id: workspaceId },
  })
  if (!order) throw notFound("Order not found.")

  const store = await prisma.ecommerceStore.findUnique({
    where: { id: order.store_id },
    select: { name: true, platform: true },
  })
  const contact =
    order.contact_id != null
      ? await prisma.contact.findUnique({
          where: { id: order.contact_id },
          select: { uuid: true, first_name: true, last_name: true, email: true, phone_e164: true },
        })
      : null

  const rawName = contact
    ? [contact.first_name, contact.last_name].filter(Boolean).join(" ") || contact.email || ""
    : ""

  return ok({
    id: order.id,
    number: order.number,
    platform: order.platform,
    status: order.status,
    financial_status: order.financial_status,
    fulfillment_status: order.fulfillment_status,
    currency: order.currency,
    total: order.total.toString(),
    line_items: order.line_items ?? [],
    tracking_url: order.tracking_url,
    tracking_number: order.tracking_number,
    placed_at: order.placed_at?.toISOString() ?? null,
    external_order_id: order.external_order_id,
    store: store ? { name: store.name } : null,
    contact: contact
      ? {
          uuid: contact.uuid,
          name: maskName(rawName),
          email: maskEmail(contact.email),
          phone: maskPhone(contact.phone_e164),
        }
      : null,
  })
})

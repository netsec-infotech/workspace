import { prisma } from "@/lib/db"
import { handler, ok, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"

/**
 * Recent ecommerce orders for a contact — rendered in the Inbox sidebar.
 * TS port of OrderContextController::index.
 */
type Ctx = { params: Promise<{ uuid: string }> }

export const GET = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params

  const contact = await prisma.contact.findFirst({
    where: { uuid, workspace_id: workspaceId },
    select: { id: true },
  })
  if (!contact) throw notFound("Contact not found.")

  const orders = await prisma.ecommerceOrder.findMany({
    where: { workspace_id: workspaceId, contact_id: contact.id },
    orderBy: { placed_at: "desc" },
    take: 5,
    select: {
      number: true,
      status: true,
      financial_status: true,
      fulfillment_status: true,
      currency: true,
      total: true,
      tracking_url: true,
      placed_at: true,
    },
  })

  return ok(
    orders.map((o) => ({
      number: o.number,
      status: o.status,
      financial_status: o.financial_status,
      fulfillment_status: o.fulfillment_status,
      currency: o.currency,
      total: o.total.toString(),
      tracking_url: o.tracking_url,
      placed_at: o.placed_at?.toISOString() ?? null,
    }))
  )
})

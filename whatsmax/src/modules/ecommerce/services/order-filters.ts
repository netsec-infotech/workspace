import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"

/**
 * Shared WHERE builder for the orders list (RSC page + GET /api/app/ecommerce/orders)
 * — mirrors OrderController@index: store / fulfillment / financial filters, and a
 * search that matches the order number OR the linked contact's email / phone.
 *
 * EcommerceOrder has no Prisma relation to Contact, so Laravel's
 * `orWhereHas('contact', …)` becomes a two-step lookup: resolve the matching
 * contact ids inside the workspace first, then OR them into the order filter.
 */

export interface OrderFilters {
  store_id?: number | string | null
  fulfillment?: string | null
  financial?: string | null
  search?: string | null
}

/** Upper bound on contact ids folded into the IN (…) list. */
const CONTACT_MATCH_LIMIT = 2000

export type ContactIdLookup = (workspaceId: number, term: string) => Promise<number[]>

/** Contacts in the workspace whose email or phone contains the term (soft-deleted excluded). */
export const findContactIdsForSearch: ContactIdLookup = async (workspaceId, term) => {
  const rows = await prisma.contact.findMany({
    where: {
      workspace_id: workspaceId,
      deleted_at: null,
      OR: [{ email: { contains: term } }, { phone_e164: { contains: term } }],
    },
    select: { id: true },
    take: CONTACT_MATCH_LIMIT,
  })
  return rows.map((r) => r.id)
}

export async function buildOrderWhere(
  workspaceId: number,
  filters: OrderFilters,
  lookup: ContactIdLookup = findContactIdsForSearch
): Promise<Prisma.EcommerceOrderWhereInput> {
  const where: Prisma.EcommerceOrderWhereInput = { workspace_id: workspaceId }

  const storeId = Number(filters.store_id)
  if (filters.store_id && Number.isInteger(storeId) && storeId > 0) where.store_id = storeId
  if (filters.fulfillment) where.fulfillment_status = filters.fulfillment
  if (filters.financial) where.financial_status = filters.financial

  const term = (filters.search ?? "").trim()
  if (term !== "") {
    const contactIds = await lookup(workspaceId, term)
    const or: Prisma.EcommerceOrderWhereInput[] = [{ number: { contains: term } }]
    if (contactIds.length > 0) or.push({ contact_id: { in: contactIds } })
    where.OR = or
  }

  return where
}

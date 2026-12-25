import { prisma } from "@/lib/db"
import { emitDomainEvent } from "@/lib/bus"

/**
 * Abandoned-cart recovery — TS port of Jobs/CheckAbandonedCartJob.php. Fires the
 * cart.abandoned trigger if a checkout was not converted into an order within
 * the delay window. Idempotent, guarded by recovered_at / recovery_triggered_at.
 *
 * Two entry points share checkAbandonedCart():
 *  - the delayed `check-abandoned-cart` worker job (precise, dispatched by the
 *    webhook processor), and
 *  - the `check-abandoned-carts` scheduler sweep (safety net for lost delayed
 *    jobs), which scans carts past the abandonment window.
 */

/** Carts older than this (minutes) with no trigger yet are swept by the scheduler. */
export const ABANDONED_SWEEP_MINUTES = 30

export async function checkAbandonedCart(cartId: number): Promise<void> {
  const cart = await prisma.ecommerceCart.findUnique({ where: { id: cartId } })
  if (!cart || cart.recovered_at || cart.recovery_triggered_at || cart.contact_id == null) return

  // If an order was placed by this contact after the cart was created, it converted.
  const since = cart.abandoned_at ?? cart.created_at
  const converted = await prisma.ecommerceOrder.findFirst({
    where: {
      store_id: cart.store_id,
      contact_id: cart.contact_id,
      placed_at: { gte: since },
    },
    select: { id: true },
  })

  if (converted) {
    await prisma.ecommerceCart.update({ where: { id: cart.id }, data: { recovered_at: new Date() } })
    return
  }

  await prisma.ecommerceCart.update({ where: { id: cart.id }, data: { recovery_triggered_at: new Date() } })

  await emitDomainEvent("cart.abandoned", {
    workspace_id: cart.workspace_id,
    contact_id: cart.contact_id,
    context: {
      cart_total: String(cart.total),
      order_currency: String(cart.currency ?? ""),
      recovery_url: String(cart.recovery_url ?? ""),
    },
    cart_total: String(cart.total),
    order_currency: String(cart.currency ?? ""),
    recovery_url: String(cart.recovery_url ?? ""),
  })
}

/**
 * Scan for abandoned carts past the sweep window that never got a delayed job
 * (or whose job was lost), and run the check for each. Called by the scheduler.
 */
export async function sweepAbandonedCarts(): Promise<number> {
  const cutoff = new Date(Date.now() - ABANDONED_SWEEP_MINUTES * 60_000)

  const carts = await prisma.ecommerceCart.findMany({
    where: {
      recovery_triggered_at: null,
      recovered_at: null,
      contact_id: { not: null },
      OR: [
        { abandoned_at: { lte: cutoff } },
        { abandoned_at: null, created_at: { lte: cutoff } },
      ],
    },
    select: { id: true },
    take: 500,
  })

  for (const cart of carts) {
    try {
      await checkAbandonedCart(cart.id)
    } catch (e) {
      console.error("[ecommerce] abandoned-cart sweep failed", { cart: cart.id, error: (e as Error).message })
    }
  }

  return carts.length
}

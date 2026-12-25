import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, notFound, fail, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { guardDemo } from "@/lib/demo"
import { getGateway } from "@/modules/billing/registry"

type Ctx = { params: Promise<{ id: string }> }

const bodySchema = z.object({
  amount_cents: z.coerce.number().int().min(1).nullable().optional(),
  reason: z.string().max(255).nullable().optional(),
})

export const POST = handler(async (req, ctx: Ctx) => {
  await requirePermission("view_payment_gateways")
  guardDemo()

  const id = numericParam((await ctx.params).id, "Payment")
  const transaction = await prisma.paymentTransaction.findUnique({ where: { id } })
  if (!transaction) throw notFound("Transaction not found.")

  if (transaction.refunded_at) {
    return fail("Transaction has already been refunded.", 422)
  }

  const body = await parseBody(req, bodySchema)

  // Refund at the gateway first — only mark the DB row refunded once the provider
  // confirms. Mirrors Laravel TransactionController::refund.
  const gateway = await getGateway(transaction.gateway ?? "stripe")
  if (!gateway) {
    return fail("Gateway not configured.", 422)
  }

  const result = await gateway.refund(transaction, body.amount_cents ?? null)
  if (!result.ok) {
    return fail(result.error ?? "Refund failed.", 422)
  }

  // gateway.refund() already set status/refunded_at/refunded_cents; persist the
  // optional reason and read back the fresh row.
  const updated = await prisma.paymentTransaction.update({
    where: { id },
    data: { refund_reason: body.reason ?? null },
  })

  return ok({
    id: updated.id,
    status: updated.status,
    refunded_at: updated.refunded_at?.toISOString() ?? null,
    refunded_cents: updated.refunded_cents,
  })
})

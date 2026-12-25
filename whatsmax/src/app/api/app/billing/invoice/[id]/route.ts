import { prisma } from "@/lib/db"
import { handler, fail } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { generateInvoicePdf, readStoredInvoice } from "@/modules/billing/invoice"

/**
 * GET /api/app/billing/invoice/[id] — the PDF invoice for one of the user's
 * payment transactions. Ports SubscriptionController::invoiceDownload: serve the
 * stored file when `invoice_path` exists, otherwise generate (and store) it on
 * demand. Scoped to the authenticated user so one user can't read another's
 * invoice.
 */
type Ctx = { params: Promise<{ id: string }> }

export const GET = handler<Ctx>(async (_req, ctx) => {
  const user = await requireUser()
  const { id } = await ctx.params
  const txId = Number(id)
  if (!Number.isInteger(txId) || txId <= 0) return fail("Not found.", 404)

  const tx = await prisma.paymentTransaction.findFirst({
    where: { id: txId, user_id: user.id },
    select: { id: true, invoice_path: true, status: true, refunded_cents: true },
  })
  if (!tx) return fail("Not found.", 404)

  // A refund changes the invoice (status badge + refunded row), so only reuse
  // the stored copy for transactions that have not been refunded since.
  const reusable = tx.status !== "refunded" && !tx.refunded_cents
  const pdf =
    (reusable ? await readStoredInvoice(tx.invoice_path) : null) ?? (await generateInvoicePdf(tx.id))
  if (!pdf) return fail("Invoice could not be generated.", 422)

  return new Response(new Uint8Array(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="invoice-${tx.id}.pdf"`,
      "Content-Length": String(pdf.length),
      "Cache-Control": "private, no-store",
    },
  })
})

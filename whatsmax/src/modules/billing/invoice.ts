import { promises as fs } from "fs"
import path from "path"
import type { PaymentTransaction } from "@prisma/client"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { renderInvoicePdf, type InvoiceData } from "./invoice-pdf"

/**
 * Invoice PDFs — the port of App\Services\Billing\InvoiceService. Laravel
 * renders `pdf.invoice` with dompdf, stores it on the default (PRIVATE) disk at
 * `invoices/{id}.pdf` and writes `payment_transactions.invoice_path`; every
 * gateway calls it right after recording a payment (`generateInvoicePdf`).
 *
 * Invoices carry customer names/emails, so they are deliberately NOT written to
 * the public storage backend: they live under `storage/app/` and are only
 * served through the authenticated /api/app/billing/invoice/[id] route.
 */

/**
 * Absolute path for a file under the invoice storage root — Laravel's
 * storage_path('app/invoices/…'). Deployments that keep invoices on another
 * volume symlink `storage/app/invoices` there; the root itself is deliberately
 * not configurable, because a path the build cannot see through makes
 * Turbopack's file tracer assume the whole project is read at runtime and copy
 * every project file into the route's NFT list.
 */
function storagePath(relative = ""): string {
  return path.resolve(process.cwd(), "storage", "app", relative)
}

/** `INV-000123` — 'INV-' . str_pad($transaction->id, 6, '0', STR_PAD_LEFT). */
export function invoiceNumber(transactionId: number): string {
  return `INV-${String(transactionId).padStart(6, "0")}`
}

/** `USD 19.00` — the Blade view prints the upper-cased code + number_format(…, 2). */
export function invoiceMoney(cents: number, currency?: string | null): string {
  return `${(currency || "USD").toUpperCase()} ${plainMoney(cents)}`
}

function plainMoney(cents: number): string {
  return ((cents || 0) / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

async function supportEmail(): Promise<string | null> {
  try {
    const row = await prisma.systemSetting.findFirst({ where: { key: "app.support_email" } })
    if (row?.value) return row.value
  } catch {
    /* settings table unavailable — fall through to env */
  }
  // config('saas.support_email') = SAAS_SUPPORT_EMAIL → MAIL_FROM_ADDRESS.
  return process.env.SAAS_SUPPORT_EMAIL || process.env.MAIL_FROM_ADDRESS || null
}

/** Pure mapping from a transaction (+ relations) to the invoice view data. */
export function buildInvoiceData(input: {
  transaction: Pick<
    PaymentTransaction,
    | "id"
    | "amount_cents"
    | "currency_code"
    | "status"
    | "tax_amount_cents"
    | "refunded_cents"
    | "created_at"
  >
  user: { name: string | null; email: string } | null
  planName: string | null
  couponCode: string | null
  brandName: string
  supportEmail: string | null
}): InvoiceData {
  const t = input.transaction
  const tax = t.tax_amount_cents ?? 0
  return {
    brandName: input.brandName,
    supportEmail: input.supportEmail,
    invoiceNumber: invoiceNumber(t.id),
    issuedAt: t.created_at.toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    }),
    customerName: input.user?.name ?? "",
    customerEmail: input.user?.email ?? "",
    description: input.planName ? `${input.planName} Plan` : "Subscription",
    couponCode: input.couponCode,
    amount: invoiceMoney(t.amount_cents, t.currency_code),
    subtotal: tax ? plainMoney(t.amount_cents - tax) : null,
    tax: tax ? plainMoney(tax) : null,
    refunded: t.refunded_cents ? plainMoney(t.refunded_cents) : null,
    total: invoiceMoney(t.amount_cents, t.currency_code),
    status: t.status,
  }
}

/** Render the PDF for a transaction id (no I/O besides the DB reads). */
export async function renderInvoiceForTransaction(transactionId: number): Promise<Buffer | null> {
  const t = await prisma.paymentTransaction.findUnique({
    where: { id: transactionId },
    include: {
      user: { select: { name: true, email: true } },
      subscription: { include: { plan: { select: { name: true } } } },
    },
  })
  if (!t) return null

  // payment_transactions.coupon_id has no FK on either side — look it up by hand.
  const coupon = t.coupon_id
    ? await prisma.coupon.findUnique({ where: { id: t.coupon_id }, select: { code: true } })
    : null

  return renderInvoicePdf(
    buildInvoiceData({
      transaction: t,
      user: t.user,
      planName: t.subscription?.plan?.name ?? null,
      couponCode: coupon?.code ?? null,
      brandName: env.appName,
      supportEmail: await supportEmail(),
    })
  )
}

/**
 * Generate + store the invoice PDF and write `invoice_path`. Returns the PDF, or
 * null on failure — never throws (InvoiceService::generate logs and returns
 * null so a PDF problem can't fail a webhook that already took the money).
 */
export async function generateInvoicePdf(transactionId: number): Promise<Buffer | null> {
  try {
    const pdf = await renderInvoiceForTransaction(transactionId)
    if (!pdf) return null

    const relative = `invoices/${transactionId}.pdf`
    const absolute = storagePath(relative)
    await fs.mkdir(storagePath("invoices"), { recursive: true })
    await fs.writeFile(absolute, pdf)

    await prisma.paymentTransaction.update({
      where: { id: transactionId },
      data: { invoice_path: relative },
    })
    return pdf
  } catch (e) {
    console.error(`[billing] invoice generation failed for transaction ${transactionId}:`, (e as Error).message)
    return null
  }
}

/** Read a previously stored invoice, or null when the file is gone. */
export async function readStoredInvoice(invoicePath: string | null | undefined): Promise<Buffer | null> {
  if (!invoicePath) return null
  const absolute = storagePath(invoicePath)
  // invoice_path comes from the DB, but never let it escape the storage root.
  if (!absolute.startsWith(storagePath() + path.sep)) return null
  try {
    return await fs.readFile(absolute)
  } catch {
    return null
  }
}

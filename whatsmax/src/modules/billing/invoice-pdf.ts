/**
 * Minimal, dependency-free PDF generator for invoices. The Laravel app renders
 * invoices with dompdf; no PDF library is available in this port, so this emits
 * a valid single-page PDF (US Letter, Helvetica / Helvetica-Bold, WinAnsi) by
 * writing the PDF object graph directly.
 *
 * Only what an invoice needs is supported: left/right-aligned text lines and
 * horizontal rules. Text is encoded as Latin-1 (WinAnsiEncoding); characters
 * outside that range are transliterated to a safe fallback.
 */

const PAGE_W = 612 // 8.5in * 72
const PAGE_H = 792 // 11in * 72
const HELV_WIDTHS_APPROX = 0.5 // average glyph width factor for right-alignment

type Align = "left" | "right"
type FontKey = "F1" | "F2" // F1 = Helvetica, F2 = Helvetica-Bold

interface TextOp {
  kind: "text"
  x: number
  y: number
  size: number
  font: FontKey
  color: [number, number, number]
  text: string
  align: Align
}

interface RuleOp {
  kind: "rule"
  y: number
  x1: number
  x2: number
  color: [number, number, number]
}

type Op = TextOp | RuleOp

/** Fields of resources/views/pdf/invoice.blade.php. */
export interface InvoiceData {
  brandName: string
  supportEmail?: string | null
  /** `INV-000123` (InvoiceService::generate). */
  invoiceNumber: string
  /** "Issued: F j, Y". */
  issuedAt: string
  customerName: string
  customerEmail: string
  /** "{Plan} Plan" or "Subscription". */
  description: string
  couponCode?: string | null
  /** "USD 19.00" — currency code + 2-decimal amount, as the Blade view prints it. */
  amount: string
  /** Only when tax_amount_cents is set. */
  subtotal?: string | null
  tax?: string | null
  refunded?: string | null
  total: string
  status: string
}

/** Escape a string for a PDF literal and coerce to WinAnsi-safe bytes. */
function pdfString(s: string): string {
  // Map a few common non-Latin1 glyphs, then drop anything still out of range.
  const cleaned = s
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/•/g, "·")
    .replace(/€/g, "EUR ")
    .replace(/[^\x20-\x7e\xa0-\xff]/g, "?")
  return cleaned.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)")
}

function textWidth(text: string, size: number): number {
  return text.length * size * HELV_WIDTHS_APPROX
}

function buildContentStream(ops: Op[]): string {
  const parts: string[] = []
  for (const op of ops) {
    if (op.kind === "rule") {
      const [r, g, b] = op.color
      parts.push(
        `${r} ${g} ${b} RG 1 w ${op.x1} ${op.y} m ${op.x2} ${op.y} l S`
      )
    } else {
      const [r, g, b] = op.color
      const x = op.align === "right" ? op.x - textWidth(op.text, op.size) : op.x
      parts.push(
        `BT /${op.font} ${op.size} Tf ${r} ${g} ${b} rg 1 0 0 1 ${x.toFixed(2)} ${op.y} Tm (${pdfString(op.text)}) Tj ET`
      )
    }
  }
  return parts.join("\n")
}

const BLACK: [number, number, number] = [0.1, 0.1, 0.1]
const BRAND: [number, number, number] = [0.31, 0.27, 0.9]
const MUTED: [number, number, number] = [0.42, 0.45, 0.5]
const LINE: [number, number, number] = [0.9, 0.91, 0.93]
const GREEN: [number, number, number] = [0.02, 0.37, 0.27]
const RED: [number, number, number] = [0.6, 0.11, 0.11]

export function renderInvoicePdf(data: InvoiceData): Buffer {
  const ops: Op[] = []
  const left = 56
  const right = PAGE_W - 56
  const text = (
    x: number,
    y: number,
    size: number,
    font: FontKey,
    color: [number, number, number],
    value: string,
    align: Align = "left"
  ) => ops.push({ kind: "text", x, y, size, font, color, text: value, align })
  let y = PAGE_H - 72

  // Header — company (left), INVOICE + number + issue date (right).
  text(left, y, 20, "F2", BRAND, data.brandName)
  text(right, y, 24, "F2", BLACK, "INVOICE", "right")
  y -= 18
  if (data.supportEmail) text(left, y, 10, "F1", MUTED, data.supportEmail)
  text(right, y, 10, "F1", MUTED, data.invoiceNumber, "right")
  y -= 14
  text(right, y, 10, "F1", MUTED, `Issued: ${data.issuedAt}`, "right")

  // Billed to
  y -= 40
  text(left, y, 9, "F2", MUTED, "BILLED TO")
  y -= 16
  text(left, y, 12, "F1", BLACK, data.customerName || data.customerEmail)
  if (data.customerName && data.customerEmail) {
    y -= 15
    text(left, y, 12, "F1", BLACK, data.customerEmail)
  }

  // Table header
  const statusX = right
  const amountX = right - 110
  y -= 40
  text(left, y, 9, "F2", MUTED, "DESCRIPTION")
  text(amountX, y, 9, "F2", MUTED, "AMOUNT", "right")
  text(statusX, y, 9, "F2", MUTED, "STATUS", "right")
  y -= 8
  ops.push({ kind: "rule", y, x1: left, x2: right, color: LINE })

  // Line item
  y -= 22
  const refunded = data.status === "refunded"
  text(left, y, 11, "F1", BLACK, data.description)
  text(amountX, y, 11, "F1", BLACK, data.amount, "right")
  text(statusX, y, 10, "F2", refunded ? RED : GREEN, refunded ? "Refunded" : "Paid", "right")
  if (data.couponCode) {
    y -= 14
    text(left, y, 9, "F1", MUTED, `Coupon: ${data.couponCode}`)
  }
  y -= 10
  ops.push({ kind: "rule", y, x1: left, x2: right, color: LINE })

  // Totals
  const labelX = right - 110
  const totalRow = (label: string, value: string, color = BLACK) => {
    y -= 20
    text(labelX, y, 11, "F1", MUTED, label, "right")
    text(right, y, 11, "F2", color, value, "right")
  }
  y -= 6
  if (data.tax) {
    if (data.subtotal) totalRow("Subtotal", data.subtotal)
    totalRow("Tax", data.tax)
  }
  if (data.refunded) totalRow("Refunded", `- ${data.refunded}`, RED)
  y -= 10
  ops.push({ kind: "rule", y, x1: labelX - 90, x2: right, color: LINE })
  y -= 22
  text(labelX, y, 13, "F2", BLACK, "Total", "right")
  text(right, y, 13, "F2", BLACK, data.total, "right")

  // Footer
  const footer = data.supportEmail
    ? `Thank you for your business - ${data.brandName} · ${data.supportEmail}`
    : `Thank you for your business - ${data.brandName}`
  ops.push({ kind: "rule", y: 96, x1: left, x2: right, color: LINE })
  text(left, 78, 9, "F1", MUTED, footer)

  return assemblePdf(buildContentStream(ops))
}

/** Assemble the PDF object graph with a correct xref table. */
function assemblePdf(content: string): Buffer {
  const objects: string[] = []
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>"
  objects[2] = "<< /Type /Pages /Kids [3 0 R] /Count 1 >>"
  objects[3] =
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
    "/Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>"
  objects[4] = `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`
  objects[5] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
  objects[6] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"

  let pdf = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"
  const offsets: number[] = []
  for (let i = 1; i < objects.length; i++) {
    offsets[i] = Buffer.byteLength(pdf, "latin1")
    pdf += `${i} 0 obj\n${objects[i]}\nendobj\n`
  }

  const xrefOffset = Buffer.byteLength(pdf, "latin1")
  const count = objects.length // includes index 0
  let xref = `xref\n0 ${count}\n0000000000 65535 f \n`
  for (let i = 1; i < count; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`
  }
  pdf += xref
  pdf += `trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`

  return Buffer.from(pdf, "latin1")
}

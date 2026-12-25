import type { Cell, CellValue, Worksheet } from "exceljs"
import { normalizeHeader, normalizeImportPhone } from "./import-normalizer"

/**
 * Bulk-import grid helpers — port of Pages/Contacts/bulkImportExcel.js
 * (cellDisplayValue, headerIndex, tagNameFromRaw / segmentNameFromRaw,
 * parseWorkbookToMatrix, downloadSampleWorkbook).
 *
 * The matrix → row mapping is pure and shared by the CSV/TSV/paste path and
 * the .xlsx path so a header is detected the same way whatever the file type.
 * ExcelJS itself is loaded lazily (`loadExcelJS`) so the ~900 KB browser build
 * only reaches the client when a workbook is actually read or generated.
 */

export interface ImportOption {
  id: number
  name: string
}

export interface BulkImportRow {
  name: string
  phone: string
  tag: string
  segment: string
}

/** Header aliases, checked exact-first then as substrings (bulkImportExcel.js headerIndex). */
export const BULK_IMPORT_HEADERS = {
  name: ["name", "full_name", "fullname", "contact_name", "contact"],
  phone: ["phone", "phone_e164", "mobile", "whatsapp", "msisdn", "number", "tel", "e164"],
  tag: ["tag", "tags", "contact_list", "contact_lists", "label", "list"],
  segment: ["segment", "segments"],
} as const

/** Columns of the sample workbook (downloadSampleWorkbook in bulkImportExcel.js). */
export const SAMPLE_WORKBOOK_HEADERS = [
  "Name",
  "Phone (E.164, country code required)",
  "Contact list (tag name, optional)",
  "Segment (static segment name, optional)",
] as const
export const SAMPLE_WORKBOOK_ROWS: string[][] = [["Jane Doe", "+15551234567", "", ""]]
export const SAMPLE_WORKBOOK_SHEET = "Contacts"
export const SAMPLE_WORKBOOK_FILENAME = "contacts-import-sample.xlsx"

/** Text a spreadsheet user would see in the cell (rich text, hyperlink, formula result…). */
export function cellDisplayValue(value: CellValue): string {
  if (value === null || value === undefined) return ""
  if (value instanceof Date) return value.toISOString()
  if (typeof value === "object") {
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((p) => p.text ?? "").join("")
    }
    if ("text" in value && value.text !== undefined) return String(value.text)
    if ("result" in value && value.result !== undefined) {
      return cellDisplayValue(value.result as CellValue)
    }
    if ("error" in value) return String(value.error)
    return ""
  }
  return String(value)
}

/**
 * Column index for a set of header aliases. Exact (normalised) matches win
 * over substring matches so "Contact list (tag name…)" cannot steal the Name
 * column; `taken` keeps a column from being mapped twice.
 */
export function headerIndex(
  headers: readonly string[],
  patterns: readonly string[],
  taken: ReadonlySet<number> = new Set(),
): number {
  const norm = headers.map(normalizeHeader)
  for (let i = 0; i < norm.length; i++) {
    if (taken.has(i) || norm[i] === "") continue
    if (patterns.includes(norm[i])) return i
  }
  for (let i = 0; i < norm.length; i++) {
    if (taken.has(i) || norm[i] === "") continue
    for (const p of patterns) {
      if (norm[i].includes(p) || p.includes(norm[i])) return i
    }
  }
  return -1
}

/** Accept a tag/segment by id or (case-insensitive) name; keep raw text for anything unknown. */
export function optionName(raw: unknown, options: readonly ImportOption[]): string {
  const s = String(raw ?? "").trim()
  if (!s) return ""
  if (/^\d+$/.test(s)) {
    const hit = options.find((o) => o.id === Number(s))
    return hit ? hit.name : ""
  }
  return options.find((o) => o.name.toLowerCase() === s.toLowerCase())?.name ?? s
}

/**
 * Map a cell matrix (first row = headers) to grid rows. Returns null when no
 * phone column can be found and the first row does not look like data
 * (header-less positional Name / Phone / Tag / Segment is accepted, like the
 * CSV path always did). Fully empty rows are skipped.
 */
export function matrixToRows(
  matrix: readonly (readonly unknown[])[],
  tags: readonly ImportOption[],
  segments: readonly ImportOption[],
): BulkImportRow[] | null {
  if (matrix.length === 0) return []
  const first = matrix[0].map((c) => String(c ?? ""))
  const taken = new Set<number>()
  const claim = (i: number) => {
    if (i >= 0) taken.add(i)
    return i
  }
  let phoneIdx = claim(headerIndex(first, BULK_IMPORT_HEADERS.phone, taken))
  let nameIdx = claim(headerIndex(first, BULK_IMPORT_HEADERS.name, taken))
  let tagIdx = claim(headerIndex(first, BULK_IMPORT_HEADERS.tag, taken))
  let segIdx = claim(headerIndex(first, BULK_IMPORT_HEADERS.segment, taken))
  let body: readonly (readonly unknown[])[] = matrix.slice(1)
  if (phoneIdx === -1) {
    const looksLikePhone = first.some((c) => normalizeImportPhone(c) !== null)
    if (!looksLikePhone) return null
    nameIdx = 0
    phoneIdx = 1
    tagIdx = 2
    segIdx = 3
    body = matrix
  }
  const cell = (r: readonly unknown[], i: number) => (i >= 0 ? String(r[i] ?? "").trim() : "")
  const rows: BulkImportRow[] = []
  for (const r of body) {
    const name = cell(r, nameIdx)
    const phone = cell(r, phoneIdx)
    const tagRaw = cell(r, tagIdx)
    const segRaw = cell(r, segIdx)
    if (!name && !phone && !tagRaw && !segRaw) continue
    rows.push({
      name,
      phone,
      tag: tagIdx >= 0 ? optionName(tagRaw, tags) : "",
      segment: segIdx >= 0 ? optionName(segRaw, segments) : "",
    })
  }
  return rows
}

/** First worksheet → rectangular string matrix (parseWorkbookToMatrix, bulkImportExcel.js). */
export function worksheetToMatrix(ws: Worksheet | undefined): string[][] {
  if (!ws) return []
  let maxCol = 0
  ws.eachRow((row) => {
    maxCol = Math.max(maxCol, row.cellCount)
  })
  if (maxCol < 1) return []
  const matrix: string[][] = []
  ws.eachRow((row) => {
    const cells: string[] = []
    for (let c = 1; c <= maxCol; c++) {
      const cell: Cell = row.getCell(c)
      cells.push(cellDisplayValue(cell.value))
    }
    matrix.push(cells)
  })
  return matrix
}

type ExcelJSModule = typeof import("exceljs")

/**
 * Lazy ExcelJS loader. In the browser bundle the package's `browser` field
 * resolves to dist/exceljs.min.js (a UMD build), on the server / in vitest to
 * the Node build; both expose `Workbook`, either directly or under `default`.
 */
export async function loadExcelJS(): Promise<ExcelJSModule> {
  const mod = (await import("exceljs")) as ExcelJSModule & { default?: ExcelJSModule }
  return typeof mod.Workbook === "function" ? mod : (mod.default as ExcelJSModule)
}

/** Parse an .xlsx (first sheet) into grid rows; null = no phone column. */
export async function parseWorkbookToRows(
  data: ArrayBuffer | Uint8Array,
  tags: readonly ImportOption[],
  segments: readonly ImportOption[],
): Promise<BulkImportRow[] | null> {
  const ExcelJS = await loadExcelJS()
  const wb = new ExcelJS.Workbook()
  // ExcelJS' typings want a Buffer, but any ArrayBuffer / typed array is accepted at runtime.
  await wb.xlsx.load(data as unknown as Parameters<typeof wb.xlsx.load>[0])
  const matrix = worksheetToMatrix(wb.worksheets[0])
  if (matrix.length === 0) return null
  return matrixToRows(matrix, tags, segments)
}

/** Build the sample workbook (sheet "Contacts", bold header, one example row) as .xlsx bytes. */
export async function buildSampleWorkbook(): Promise<ArrayBuffer> {
  const ExcelJS = await loadExcelJS()
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet(SAMPLE_WORKBOOK_SHEET)
  ws.addRow([...SAMPLE_WORKBOOK_HEADERS])
  for (const row of SAMPLE_WORKBOOK_ROWS) ws.addRow(row)
  ws.getRow(1).font = { bold: true }
  ws.columns.forEach((col, i) => {
    col.width = Math.max(14, SAMPLE_WORKBOOK_HEADERS[i]?.length ?? 0)
  })
  const out = await wb.xlsx.writeBuffer()
  // Node returns a Buffer (an ArrayBuffer view), the browser build an ArrayBuffer.
  if (out instanceof ArrayBuffer) return out
  const copy = new Uint8Array((out as unknown as Uint8Array).byteLength)
  copy.set(out as unknown as Uint8Array)
  return copy.buffer
}

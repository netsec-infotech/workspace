import { describe, it, expect } from "vitest"
import {
  buildSampleWorkbook,
  cellDisplayValue,
  headerIndex,
  loadExcelJS,
  matrixToRows,
  optionName,
  parseWorkbookToRows,
  SAMPLE_WORKBOOK_HEADERS,
  SAMPLE_WORKBOOK_SHEET,
} from "@/modules/shared/bulk-import-xlsx"

/**
 * Port of Pages/Contacts/bulkImportExcel.js: the .xlsx → grid-row mapping
 * used by the bulk-import page. A regression here silently changes which
 * phone / tag / segment lands on each imported contact.
 */
const tags = [
  { id: 3, name: "VIP" },
  { id: 7, name: "Newsletter" },
]
const segments = [{ id: 11, name: "Leads" }]

async function workbookBytes(rows: unknown[][], sheet = "Sheet1"): Promise<ArrayBuffer> {
  const ExcelJS = await loadExcelJS()
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet(sheet)
  for (const r of rows) ws.addRow(r)
  const buf = await wb.xlsx.writeBuffer()
  const view = buf as unknown as Uint8Array
  return view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength) as ArrayBuffer
}

describe("cellDisplayValue", () => {
  it("renders the text a spreadsheet user sees", () => {
    expect(cellDisplayValue(null)).toBe("")
    expect(cellDisplayValue(undefined)).toBe("")
    expect(cellDisplayValue("x")).toBe("x")
    expect(cellDisplayValue(15551234567)).toBe("15551234567")
    expect(cellDisplayValue({ richText: [{ text: "+1" }, { text: "555" }] })).toBe("+1555")
    expect(cellDisplayValue({ text: "Jane", hyperlink: "mailto:j@x.io" })).toBe("Jane")
    expect(cellDisplayValue({ formula: "A1&B1", result: "+15551234567" })).toBe("+15551234567")
  })
})

describe("headerIndex", () => {
  it("prefers exact matches over substrings and skips taken columns", () => {
    const headers = ["Contact list (tag name, optional)", "Name", "Phone (E.164, country code required)"]
    expect(headerIndex(headers, ["name", "full_name", "contact"])).toBe(1)
    expect(headerIndex(headers, ["phone", "mobile"])).toBe(2)
    expect(headerIndex(headers, ["tag", "contact_list"])).toBe(0)
    expect(headerIndex(headers, ["name"], new Set([1]))).toBe(0)
    expect(headerIndex(headers, ["segment"])).toBe(-1)
  })
})

describe("optionName", () => {
  it("resolves ids and case-insensitive names, keeps unknown text, drops unknown ids", () => {
    expect(optionName("3", tags)).toBe("VIP")
    expect(optionName("vip", tags)).toBe("VIP")
    expect(optionName("Gold", tags)).toBe("Gold")
    expect(optionName("99", tags)).toBe("")
    expect(optionName("  ", tags)).toBe("")
  })
})

describe("matrixToRows", () => {
  it("maps the Laravel sample headers and skips empty rows", () => {
    const rows = matrixToRows(
      [
        [...SAMPLE_WORKBOOK_HEADERS],
        ["Jane Doe", "+15551234567", "vip", "leads"],
        ["", "", "", ""],
        ["", "+15550000000", "7", "Unknown seg"],
      ],
      tags,
      segments,
    )
    expect(rows).toEqual([
      { name: "Jane Doe", phone: "+15551234567", tag: "VIP", segment: "Leads" },
      { name: "", phone: "+15550000000", tag: "Newsletter", segment: "Unknown seg" },
    ])
  })
  it("returns null without a phone column unless the first row is positional data", () => {
    expect(matrixToRows([["Name", "Email"], ["Jane", "j@x.io"]], tags, segments)).toBeNull()
    expect(matrixToRows([["Jane", "+15551234567", "VIP"]], tags, segments)).toEqual([
      { name: "Jane", phone: "+15551234567", tag: "VIP", segment: "" },
    ])
    expect(matrixToRows([], tags, segments)).toEqual([])
  })
})

describe("parseWorkbookToRows", () => {
  it("reads the first sheet, numeric cells and formulas of a generated workbook", async () => {
    const bytes = await workbookBytes([
      ["Name", "Phone", "Contact list", "Segment"],
      ["Ada Lovelace", 447700900123, "VIP", "Leads"],
      ["Rich", { richText: [{ text: "+1" }, { text: "5551234567" }] }, "", ""],
      ["Formula", { formula: "\"+1\"&\"5559876543\"", result: "+15559876543" }, "newsletter", 11],
    ])
    const rows = await parseWorkbookToRows(bytes, tags, segments)
    expect(rows).toEqual([
      { name: "Ada Lovelace", phone: "447700900123", tag: "VIP", segment: "Leads" },
      { name: "Rich", phone: "+15551234567", tag: "", segment: "" },
      { name: "Formula", phone: "+15559876543", tag: "Newsletter", segment: "Leads" },
    ])
  })
  it("only looks at the first worksheet", async () => {
    const ExcelJS = await loadExcelJS()
    const wb = new ExcelJS.Workbook()
    wb.addWorksheet("Notes").addRow(["nothing useful"])
    wb.addWorksheet("Contacts").addRow(["Name", "Phone"])
    const buf = (await wb.xlsx.writeBuffer()) as unknown as Uint8Array
    const rows = await parseWorkbookToRows(new Uint8Array(buf), tags, segments)
    expect(rows).toBeNull()
  })
  it("returns null for an empty workbook", async () => {
    expect(await parseWorkbookToRows(await workbookBytes([]), tags, segments)).toBeNull()
  })
})

describe("buildSampleWorkbook", () => {
  it("round-trips through the parser with the Laravel columns", async () => {
    const bytes = await buildSampleWorkbook()
    expect(bytes.byteLength).toBeGreaterThan(0)
    const ExcelJS = await loadExcelJS()
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(bytes as unknown as Parameters<typeof wb.xlsx.load>[0])
    expect(wb.worksheets[0].name).toBe(SAMPLE_WORKBOOK_SHEET)
    expect(wb.worksheets[0].getRow(1).font?.bold).toBe(true)
    const rows = await parseWorkbookToRows(bytes, tags, segments)
    expect(rows).toEqual([{ name: "Jane Doe", phone: "+15551234567", tag: "", segment: "" }])
  })
})

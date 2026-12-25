"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  ArrowLeft,
  Download,
  FileSpreadsheet,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import {
  detectDelimiter,
  normalizeImportPhone,
  parseCsvMatrix,
  stripBom,
} from "@/modules/shared/import-normalizer"
import {
  buildSampleWorkbook,
  matrixToRows,
  optionName,
  parseWorkbookToRows,
  SAMPLE_WORKBOOK_FILENAME,
  type BulkImportRow,
} from "@/modules/shared/bulk-import-xlsx"

/**
 * Bulk-import grid — ports Pages/Contacts/BulkImport.jsx + bulkImportExcel.js
 * without the Handsontable dependency: an editable table (Name, Phone, Tag,
 * Segment dropdowns), paste-from-spreadsheet, .xlsx (ExcelJS, loaded on
 * demand) / CSV / TSV upload, sample workbook download, max 500 rows →
 * POST /api/app/contacts/bulk.
 */

const DEFAULT_ROWS = 10
const MAX_ROWS = 500
const NONE = ""

interface Option {
  id: number
  name: string
}
interface GridRow {
  key: number
  name: string
  phone: string
  tag: string
  segment: string
}

let keySeq = 1
const blankRow = (): GridRow => ({ key: keySeq++, name: "", phone: "", tag: NONE, segment: NONE })
const emptyRows = (n: number) => Array.from({ length: n }, blankRow)

const SAMPLE =
  "Name,Phone,Tag,Segment\nJane Doe,+14155551234,VIP,Newsletter\nJohn Smith,+14155555678,,\n"

const toGridRows = (rows: BulkImportRow[] | null): GridRow[] | null =>
  rows === null ? null : rows.map((r) => ({ ...blankRow(), ...r }))

/** Parse pasted / uploaded text into grid rows (header row optional, same mapping as .xlsx). */
function textToRows(text: string, tags: Option[], segments: Option[]): GridRow[] | null {
  const clean = stripBom(text)
  const matrix = parseCsvMatrix(clean, detectDelimiter(clean))
  return toGridRows(matrixToRows(matrix, tags, segments))
}

/** Trigger a browser download of in-memory bytes. */
function saveBlob(data: BlobPart, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function BulkImportClient({ tags, segments }: { tags: Option[]; segments: Option[] }) {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const [rows, setRows] = useState<GridRow[]>(() => emptyRows(DEFAULT_ROWS))
  const [parsingError, setParsingError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [sampleBusy, setSampleBusy] = useState(false)
  const [result, setResult] = useState<string | null>(null)

  function update(key: number, patch: Partial<GridRow>) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  }

  function loadRows(parsed: GridRow[]) {
    const capped = parsed.slice(0, MAX_ROWS)
    if (parsed.length > MAX_ROWS) toast.warning(`Only the first ${MAX_ROWS} rows were loaded.`)
    setRows(capped.length >= DEFAULT_ROWS ? capped : [...capped, ...emptyRows(DEFAULT_ROWS - capped.length)])
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    setParsingError("")
    if (!file) return
    const isXlsx = /\.xlsx$/i.test(file.name)
    if (/\.xls$/i.test(file.name)) {
      setParsingError("Legacy .xls workbooks are not supported — save the sheet as .xlsx and upload that.")
      return
    }
    if (!isXlsx && !/\.(csv|tsv|txt)$/i.test(file.name)) {
      setParsingError("Please choose a .xlsx, .csv, .tsv or .txt file.")
      return
    }
    setParsing(true)
    try {
      // .xlsx: first worksheet via ExcelJS (parseWorkbookToMatrix in bulkImportExcel.js).
      const parsed = isXlsx
        ? toGridRows(await parseWorkbookToRows(await file.arrayBuffer(), tags, segments))
        : textToRows(await file.text(), tags, segments)
      if (parsed === null) {
        setParsingError("Could not find a Phone column. Use the sample file headers.")
        return
      }
      loadRows(parsed)
    } catch {
      setParsingError("Could not read that file. Try exporting as .xlsx from Excel or Google Sheets.")
    } finally {
      setParsing(false)
    }
  }

  /** Sample workbook with the Laravel columns (downloadSampleWorkbook in bulkImportExcel.js). */
  async function downloadSample() {
    setSampleBusy(true)
    try {
      saveBlob(
        await buildSampleWorkbook(),
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        SAMPLE_WORKBOOK_FILENAME,
      )
    } catch {
      toast.error("Could not generate the sample workbook.")
    } finally {
      setSampleBusy(false)
    }
  }

  /** Paste a block of spreadsheet cells starting at the focused row. */
  function onPaste(e: React.ClipboardEvent, startKey: number, field: keyof GridRow) {
    const text = e.clipboardData.getData("text/plain")
    if (!text.includes("\n") && !text.includes("\t")) return // plain single-cell paste
    e.preventDefault()
    const matrix = parseCsvMatrix(stripBom(text), "\t")
    setRows((rs) => {
      const start = rs.findIndex((r) => r.key === startKey)
      const order: (keyof GridRow)[] = ["name", "phone", "tag", "segment"]
      const fieldOffset = Math.max(0, order.indexOf(field))
      const next = [...rs]
      matrix.forEach((cells, i) => {
        const idx = start + i
        if (idx >= MAX_ROWS) return
        const row = { ...(next[idx] ?? blankRow()) }
        cells.forEach((cell, j) => {
          const target = order[fieldOffset + j]
          if (!target) return
          if (target === "tag") row.tag = optionName(cell, tags)
          else if (target === "segment") row.segment = optionName(cell, segments)
          else if (target === "name") row.name = cell.trim()
          else if (target === "phone") row.phone = cell.trim()
        })
        next[idx] = row
      })
      return next
    })
  }

  function addRows(n = 5) {
    setRows((rs) => [...rs, ...emptyRows(Math.min(n, MAX_ROWS - rs.length))])
  }

  function resetTable() {
    setParsingError("")
    setResult(null)
    if (fileRef.current) fileRef.current.value = ""
    setRows(emptyRows(DEFAULT_ROWS))
  }

  const filled = rows.filter((r) => r.phone.trim() !== "")
  const unknownTags = [...new Set(filled.map((r) => r.tag).filter((t) => t && !tags.some((o) => o.name === t)))]
  const unknownSegments = [
    ...new Set(filled.map((r) => r.segment).filter((s) => s && !segments.some((o) => o.name === s))),
  ]

  async function confirmUpload() {
    if (filled.length === 0) {
      toast.error("Add at least one row with a phone number in international format (e.g. +1…).")
      return
    }
    setSubmitting(true)
    const payload = filled.map((r) => ({
      name: r.name.trim() || null,
      phone_e164: r.phone.trim(),
      tag_id: tags.find((t) => t.name === r.tag)?.id ?? null,
      segment_id: segments.find((s) => s.name === r.segment)?.id ?? null,
    }))
    const res = await fetch("/api/app/contacts/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows: payload }),
    })
    setSubmitting(false)
    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(body?.message || "Bulk import failed.")
      return
    }
    setResult(body.message ?? `Imported ${body.created} contact(s).`)
    toast.success(body.message ?? "Bulk import finished.")
    setRows(emptyRows(DEFAULT_ROWS))
    router.refresh()
  }

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" asChild className="-ml-2">
        <Link href="/app/contacts">
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to contacts
        </Link>
      </Button>

      <PageHeader
        title="Bulk import"
        description="Type or paste up to 500 contacts, or load an Excel (.xlsx) or CSV file, and assign a tag and segment per row."
      >
        <Button variant="outline" onClick={downloadSample} disabled={sampleBusy}>
          {sampleBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
          Sample workbook
        </Button>
        <Button variant="ghost" size="sm" asChild>
          <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE)}`} download="bulk-import-sample.csv">
            Sample CSV
          </a>
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.csv,.tsv,.txt"
          className="hidden"
          onChange={onFile}
        />
        <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={parsing}>
          {parsing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileSpreadsheet className="mr-2 h-4 w-4" />}
          Load file
        </Button>
      </PageHeader>

      <PageOverview feature="contacts-import" />

      {parsingError && <p className="text-destructive text-sm">{parsingError}</p>}
      {result && (
        <p className="rounded-md border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-800 dark:border-green-800 dark:bg-green-950/40 dark:text-green-200">
          {result}
        </p>
      )}

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle className="text-base">
            Rows <span className="text-muted-foreground font-normal">({filled.length} with a phone)</span>
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => addRows(5)} disabled={rows.length >= MAX_ROWS}>
              <Plus className="mr-1 h-4 w-4" /> 5 rows
            </Button>
            <Button variant="outline" size="sm" onClick={resetTable}>
              <RotateCcw className="mr-1 h-4 w-4" /> Reset
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="max-h-[520px] overflow-auto">
            <Table>
              <TableHeader className="bg-card sticky top-0 z-10">
                <TableRow>
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Phone (E.164)</TableHead>
                  <TableHead className="w-44">Tag</TableHead>
                  <TableHead className="w-44">Segment</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r, i) => {
                  const badPhone = r.phone.trim() !== "" && normalizeImportPhone(r.phone) === null
                  return (
                    <TableRow key={r.key}>
                      <TableCell className="text-muted-foreground text-xs">{i + 1}</TableCell>
                      <TableCell>
                        <Input
                          value={r.name}
                          aria-label={`Row ${i + 1} name`}
                          onChange={(e) => update(r.key, { name: e.target.value })}
                          onPaste={(e) => onPaste(e, r.key, "name")}
                          className="h-8"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          value={r.phone}
                          aria-label={`Row ${i + 1} phone`}
                          placeholder="+14155551234"
                          aria-invalid={badPhone || undefined}
                          onChange={(e) => update(r.key, { phone: e.target.value })}
                          onPaste={(e) => onPaste(e, r.key, "phone")}
                          className={badPhone ? "border-destructive h-8 font-mono" : "h-8 font-mono"}
                        />
                      </TableCell>
                      <TableCell>
                        <select
                          aria-label={`Row ${i + 1} tag`}
                          value={r.tag}
                          onChange={(e) => update(r.key, { tag: e.target.value })}
                          className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
                        >
                          <option value={NONE}>—</option>
                          {tags.map((t) => (
                            <option key={t.id} value={t.name}>
                              {t.name}
                            </option>
                          ))}
                          {r.tag && !tags.some((t) => t.name === r.tag) && (
                            <option value={r.tag}>{r.tag} (unknown)</option>
                          )}
                        </select>
                      </TableCell>
                      <TableCell>
                        <select
                          aria-label={`Row ${i + 1} segment`}
                          value={r.segment}
                          onChange={(e) => update(r.key, { segment: e.target.value })}
                          className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
                        >
                          <option value={NONE}>—</option>
                          {segments.map((s) => (
                            <option key={s.id} value={s.name}>
                              {s.name}
                            </option>
                          ))}
                          {r.segment && !segments.some((s) => s.name === r.segment) && (
                            <option value={r.segment}>{r.segment} (unknown)</option>
                          )}
                        </select>
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground h-8 w-8"
                          aria-label="Remove row"
                          onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : rs))}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {(unknownTags.length > 0 || unknownSegments.length > 0) && (
        <p className="text-muted-foreground text-xs">
          Unknown {unknownTags.length ? `tags (${unknownTags.join(", ")})` : ""}
          {unknownTags.length && unknownSegments.length ? " and " : ""}
          {unknownSegments.length ? `segments (${unknownSegments.join(", ")})` : ""} are ignored — create
          them first or pick an existing one.
        </p>
      )}

      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-xs">
          Paste cells straight from a spreadsheet (Name, Phone, Tag, Segment) or load an .xlsx / CSV file with
          those headers. Phone numbers must include the country calling code (e.g. +1); 0044… or (415) 555-1234
          are normalised to E.164.
        </p>
        <Button onClick={confirmUpload} disabled={submitting || filled.length === 0}>
          {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
          Import {filled.length} contact{filled.length === 1 ? "" : "s"}
        </Button>
      </div>
    </div>
  )
}

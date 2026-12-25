"use client"

import { useCallback, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Table2,
  Upload,
  XCircle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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
import { cn } from "@/lib/utils"
import {
  IMPORT_TARGET_FIELDS,
  type ImportTargetField,
  detectDelimiter,
  detectImportField,
  parseCsvMatrix,
  stripBom,
} from "@/modules/shared/import-normalizer"
import { ChipPicker, TagPicker, toggleInSet } from "./chip-picker"
import { useTranslation } from "react-i18next"

/**
 * CSV import wizard — ports Pages/Contacts/ImportCsvModal.jsx: drag-drop /
 * pick a file (10 MB, 10,000 rows), delimiter detection, header toggle,
 * per-column mapping to the 11 contact fields, apply tags / segments to every
 * row, 250-row chunks to /api/app/contacts/import-rows with progress + cancel,
 * and a result screen with up to 25 row errors.
 */

const MAX_FILE_SIZE = 10 * 1024 * 1024
const MAX_ROWS = 10000
const CHUNK_SIZE = 250
const SKIP = "skip"

type Mapping = ImportTargetField | typeof SKIP
type Step = "upload" | "map" | "importing" | "done"
interface RowError {
  row: number
  message: string
}
interface Stats {
  created: number
  updated: number
  skipped: number
  errors: RowError[]
}

// ImportCsvModal.jsx: t(`contacts_import.field_${f}`)
const fieldLabelKey = (f: Mapping) => `contacts_import.field_${f}`

const SAMPLE =
  "first_name,last_name,phone,email,country,language,tags,opt_in_whatsapp,opt_in_sms,opt_in_email\n" +
  "Jane,Doe,+14155551234,jane@example.com,US,en,\"vip,newsletter\",yes,yes,yes\n" +
  "John,Smith,+14155555678,john@example.com,GB,en,newsletter,yes,no,yes\n"

const prettyBytes = (n: number) =>
  n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`

const STEPS: { key: Step; label: string }[] = [
  { key: "upload", label: "contacts_import.step_upload" },
  { key: "map", label: "contacts_import.step_map" },
  { key: "importing", label: "contacts_import.step_import" },
  { key: "done", label: "contacts_import.step_done" },
]

export function ImportClient({
  tags = [],
  segments = [],
}: {
  tags?: { id: number; name: string }[]
  segments?: { id: number; name: string }[]
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const fileInput = useRef<HTMLInputElement>(null)
  const cancelRef = useRef(false)

  const [step, setStep] = useState<Step>("upload")
  const [dragging, setDragging] = useState(false)
  const [fileMeta, setFileMeta] = useState<{ name: string; size: number } | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [truncated, setTruncated] = useState(false)
  const [rawRows, setRawRows] = useState<string[][]>([])
  const [hasHeader, setHasHeader] = useState(true)
  const [mapping, setMapping] = useState<Mapping[]>([])
  const [progress, setProgress] = useState({ processed: 0, total: 0 })
  const [stats, setStats] = useState<Stats>({ created: 0, updated: 0, skipped: 0, errors: [] })
  const [importError, setImportError] = useState<string | null>(null)
  const [cancelled, setCancelled] = useState(false)
  const [applyTagNames, setApplyTagNames] = useState<Set<string>>(new Set())
  const [applySegmentIds, setApplySegmentIds] = useState<Set<number>>(new Set())

  const headers = useMemo(() => {
    if (rawRows.length === 0) return []
    const width = Math.max(...rawRows.map((r) => r.length))
    return Array.from({ length: width }, (_, i) =>
      hasHeader
        ? String(rawRows[0]?.[i] ?? "").trim() || t("contacts_import.column_n", { n: i + 1 })
        : t("contacts_import.column_n", { n: i + 1 })
    )
  }, [rawRows, hasHeader, t])

  const dataRows = useMemo(() => (hasHeader ? rawRows.slice(1) : rawRows), [rawRows, hasHeader])

  const sampleFor = useCallback(
    (col: number) => {
      const samples: string[] = []
      for (const row of dataRows) {
        const v = String(row[col] ?? "").trim()
        if (v) samples.push(v)
        if (samples.length >= 3) break
      }
      return samples
    },
    [dataRows]
  )

  const identifierMapped = mapping.includes("phone_e164") || mapping.includes("email")
  const duplicateTargets = useMemo(() => {
    const seen = new Set<string>()
    const dupes = new Set<string>()
    for (const f of mapping) {
      if (f === SKIP) continue
      if (seen.has(f)) dupes.add(f)
      seen.add(f)
    }
    return dupes
  }, [mapping])

  function resetAll() {
    setStep("upload")
    setDragging(false)
    setFileMeta(null)
    setFileError(null)
    setTruncated(false)
    setRawRows([])
    setHasHeader(true)
    setMapping([])
    setProgress({ processed: 0, total: 0 })
    setStats({ created: 0, updated: 0, skipped: 0, errors: [] })
    setImportError(null)
    setCancelled(false)
    setApplyTagNames(new Set())
    setApplySegmentIds(new Set())
    cancelRef.current = false
    if (fileInput.current) fileInput.current.value = ""
  }

  function acceptFile(file: File | undefined) {
    setFileError(null)
    if (!file) return
    if (!/\.(csv|txt|tsv)$/i.test(file.name)) {
      setFileError(t("contacts_import.err_file_type"))
      return
    }
    if (file.size > MAX_FILE_SIZE) {
      setFileError(t("contacts_import.err_file_size"))
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const text = stripBom(String(reader.result ?? ""))
        const rows = parseCsvMatrix(text, detectDelimiter(text))
        if (rows.length < 1) {
          setFileError(t("contacts_import.err_empty"))
          return
        }
        const headerLikely = rows.length > 1 && rows[0].some((c) => detectImportField(c) !== null)
        setTruncated(rows.length - 1 > MAX_ROWS)
        setRawRows(rows.slice(0, MAX_ROWS + 1))
        setHasHeader(headerLikely)
        setFileMeta({ name: file.name, size: file.size })
        const width = Math.max(...rows.map((r) => r.length))
        setMapping(
          Array.from({ length: width }, (_, i) =>
            headerLikely ? (detectImportField(rows[0]?.[i]) ?? SKIP) : SKIP
          )
        )
        setStep("map")
      } catch {
        setFileError(t("contacts_import.err_parse"))
      }
    }
    reader.onerror = () => setFileError(t("contacts_import.err_parse"))
    reader.readAsText(file)
  }

  function toggleHeader(next: boolean) {
    setHasHeader(next)
    setMapping((m) =>
      m.map((f, i) => (next ? (detectImportField(rawRows[0]?.[i]) ?? f) : f))
    )
  }

  function buildPayloadRows() {
    return dataRows
      .map((row) => {
        const obj: Record<string, string> = {}
        mapping.forEach((field, col) => {
          if (field === SKIP) return
          const v = String(row[col] ?? "").trim()
          if (v !== "" && obj[field] === undefined) obj[field] = v
        })
        return obj
      })
      .filter((obj) => Object.keys(obj).length > 0)
  }

  async function startImport() {
    const rows = buildPayloadRows()
    if (rows.length === 0) {
      setImportError(t("contacts_import.err_no_rows"))
      return
    }
    cancelRef.current = false
    setCancelled(false)
    setImportError(null)
    setStats({ created: 0, updated: 0, skipped: 0, errors: [] })
    setProgress({ processed: 0, total: rows.length })
    setStep("importing")

    const totals: Stats = { created: 0, updated: 0, skipped: 0, errors: [] }
    try {
      for (let offset = 0; offset < rows.length; offset += CHUNK_SIZE) {
        if (cancelRef.current) {
          setCancelled(true)
          break
        }
        const chunk = rows.slice(offset, offset + CHUNK_SIZE)
        const res = await fetch("/api/app/contacts/import-rows", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rows: chunk,
            tag_names: [...applyTagNames],
            segment_ids: [...applySegmentIds],
          }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data?.message || t("contacts_import.err_import_failed"))
        totals.created += data.created ?? 0
        totals.updated += data.updated ?? 0
        totals.skipped += data.skipped ?? 0
        for (const err of (data.errors ?? []) as RowError[]) {
          if (totals.errors.length < 25) totals.errors.push({ ...err, row: offset + err.row })
        }
        setStats({ ...totals, errors: [...totals.errors] })
        setProgress({ processed: Math.min(offset + chunk.length, rows.length), total: rows.length })
      }
    } catch (e) {
      setImportError((e as Error).message || t("contacts_import.err_import_failed"))
    }
    setStep("done")
    router.refresh()
  }

  const percent = progress.total > 0 ? Math.round((progress.processed / progress.total) * 100) : 0
  const stepIndex = STEPS.findIndex((s) => s.key === step)
  const selectableFields: Mapping[] = [SKIP, ...IMPORT_TARGET_FIELDS]

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" asChild className="-ml-2">
        <Link href="/app/contacts">
          <ArrowLeft className="mr-2 h-4 w-4" /> {t("contacts_page.back_to_contacts")}
        </Link>
      </Button>

      <PageHeader
        title={t("contacts_import.title")}
        description={t("contacts_import.subtitle")}
      >
        <Button variant="outline" asChild>
          <Link href="/app/contacts/bulk-import">
            <Table2 className="mr-2 h-4 w-4" /> {t("contacts_import.bulk_import_grid")}
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE)}`} download="contacts-sample.csv">
            <Download className="mr-2 h-4 w-4" /> {t("contacts_import.sample_csv")}
          </a>
        </Button>
      </PageHeader>

      <PageOverview feature="contacts-import" />

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2" aria-label={t("contacts_import.steps_label")}>
            {STEPS.map((s, i) => (
              <div key={s.key} className="flex items-center gap-2">
                <div
                  className={cn(
                    "flex items-center gap-1.5 text-xs font-medium",
                    i <= stepIndex ? "text-primary" : "text-muted-foreground"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-5 w-5 items-center justify-center rounded-full text-[10px]",
                      i < stepIndex
                        ? "bg-primary text-primary-foreground"
                        : i === stepIndex
                          ? "border-primary border-2"
                          : "border"
                    )}
                  >
                    {i < stepIndex ? "✓" : i + 1}
                  </span>
                  {t(s.label)}
                </div>
                {i < STEPS.length - 1 && (
                  <div className={cn("h-px w-6", i < stepIndex ? "bg-primary" : "bg-border")} />
                )}
              </div>
            ))}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {step === "upload" && (
            <div className="space-y-4">
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInput.current?.click()}
                onKeyDown={(e) => e.key === "Enter" && fileInput.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragging(false)
                  acceptFile(e.dataTransfer.files?.[0])
                }}
                className={cn(
                  "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors",
                  dragging ? "border-primary bg-primary/5" : "hover:border-primary/50"
                )}
              >
                <FileSpreadsheet className="text-muted-foreground h-10 w-10" />
                <p className="text-sm font-medium">{t("contacts_import.drop_title")}</p>
                <p className="text-muted-foreground text-xs">
                  {t("contacts_import.drop_hint")}
                </p>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".csv,.tsv,.txt,text/csv,text/plain"
                  className="hidden"
                  onChange={(e) => acceptFile(e.target.files?.[0])}
                />
              </div>
              {fileError && (
                <p className="text-destructive flex items-center gap-2 text-sm">
                  <XCircle className="h-4 w-4" /> {fileError}
                </p>
              )}
              <div className="text-muted-foreground space-y-1 text-xs">
                <p>{t("contacts_import.recognised_columns_hint")}</p>
                <p>{t("contacts_import.match_hint")}</p>
              </div>
            </div>
          )}

          {step === "map" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <span className="font-medium">{fileMeta?.name}</span>{" "}
                  <span className="text-muted-foreground">
                    · {prettyBytes(fileMeta?.size ?? 0)} · {t("contacts_import.rows_detected", { count: dataRows.length.toLocaleString() })}
                  </span>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={hasHeader} onCheckedChange={(v) => toggleHeader(Boolean(v))} />
                  {t("contacts_import.has_header")}
                </label>
              </div>
              {truncated && (
                <p className="flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0" /> {t("contacts_import.truncated", { max: MAX_ROWS.toLocaleString() })}
                </p>
              )}

              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("contacts_import.csv_column")}</TableHead>
                      <TableHead>{t("contacts_import.preview")}</TableHead>
                      <TableHead className="w-56">{t("contacts_import.maps_to")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {headers.map((h, col) => (
                      <TableRow key={col}>
                        <TableCell className="font-medium">{h}</TableCell>
                        <TableCell className="text-muted-foreground max-w-xs truncate text-xs">
                          {sampleFor(col).join(" · ") || "—"}
                        </TableCell>
                        <TableCell>
                          <Select
                            value={mapping[col] ?? SKIP}
                            onValueChange={(v) =>
                              setMapping((m) => m.map((f, i) => (i === col ? (v as Mapping) : f)))
                            }
                          >
                            <SelectTrigger
                              className={cn(
                                mapping[col] !== SKIP && duplicateTargets.has(mapping[col]) && "border-destructive"
                              )}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {selectableFields.map((f) => (
                                <SelectItem key={f} value={f}>
                                  {t(fieldLabelKey(f))}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {!identifierMapped && (
                <p className="text-destructive flex items-center gap-2 text-sm">
                  <AlertTriangle className="h-4 w-4" /> {t("contacts_import.need_identifier")}
                </p>
              )}
              {duplicateTargets.size > 0 && (
                <p className="text-destructive flex items-center gap-2 text-sm">
                  <AlertTriangle className="h-4 w-4" />{" "}
                  {t("contacts_import.duplicate_fields", {
                    fields: [...duplicateTargets].map((f) => t(fieldLabelKey(f as Mapping))).join(", "),
                  })}
                </p>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2 rounded-lg border p-3">
                  <Label>{t("contacts_import.apply_tags_label")}</Label>
                  <TagPicker tags={tags} selected={applyTagNames} onChange={setApplyTagNames} />
                </div>
                <div className="space-y-2 rounded-lg border p-3">
                  <Label>{t("contacts_import.apply_segments_label")}</Label>
                  <ChipPicker
                    options={segments.map((s) => ({ key: s.id, label: s.name }))}
                    selected={applySegmentIds}
                    onToggle={(id) => setApplySegmentIds((prev) => toggleInSet(prev, id))}
                    emptyText={t("contacts_import.no_segments_hint")}
                  />
                </div>
              </div>

              {importError && <p className="text-destructive text-sm">{importError}</p>}

              <div className="flex items-center justify-between">
                <Button variant="outline" onClick={resetAll}>
                  <ArrowLeft className="mr-2 h-4 w-4" /> {t("contacts_import.choose_another")}
                </Button>
                <Button
                  onClick={startImport}
                  disabled={!identifierMapped || duplicateTargets.size > 0 || dataRows.length === 0}
                >
                  {t("contacts_import.start_import", { count: dataRows.length.toLocaleString() })}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {step === "importing" && (
            <div className="space-y-4 py-6">
              <div className="flex items-center gap-3">
                <Loader2 className="text-primary h-5 w-5 animate-spin" />
                <p className="text-sm font-medium">
                  {t("contacts_import.importing", { processed: progress.processed.toLocaleString(), total: progress.total.toLocaleString() })}
                </p>
              </div>
              <Progress value={percent} aria-label={t("contacts_import.progress_label")} />
              <p className="text-muted-foreground text-xs">
                {t("contacts_import.stats_line", { created: stats.created, updated: stats.updated, skipped: stats.skipped })}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  cancelRef.current = true
                }}
              >
                {t("contacts_import.cancel_import")}
              </Button>
            </div>
          )}

          {step === "done" && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                {importError ? (
                  <XCircle className="text-destructive h-6 w-6" />
                ) : (
                  <CheckCircle2 className="h-6 w-6 text-green-700 dark:text-green-400" />
                )}
                <div>
                  <p className="font-medium">
                    {importError
                      ? t("contacts_import.stopped")
                      : cancelled
                        ? t("contacts_import.cancelled")
                        : t("contacts_import.complete")}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    {t("contacts_import.stats_line", { created: stats.created, updated: stats.updated, skipped: stats.skipped })}
                    {cancelled && ` · ${t("contacts_import.processed_of", { processed: progress.processed.toLocaleString(), total: progress.total.toLocaleString() })}`}
                  </p>
                  {importError && <p className="text-destructive text-sm">{importError}</p>}
                </div>
              </div>

              {stats.errors.length > 0 && (
                <div className="rounded-lg border">
                  <p className="border-b px-3 py-2 text-xs font-medium">
                    {t("contacts_import.errors_title", { count: stats.errors.length })}
                  </p>
                  <ul className="max-h-56 divide-y overflow-y-auto text-xs">
                    {stats.errors.map((err, i) => (
                      <li key={i} className="flex gap-3 px-3 py-1.5">
                        <span className="text-muted-foreground w-16 shrink-0">{t("contacts_import.row_n", { n: err.row })}</span>
                        <span>{err.message}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-center justify-between">
                <Button variant="outline" onClick={resetAll}>
                  <RefreshCw className="mr-2 h-4 w-4" /> {t("contacts_import.import_more")}
                </Button>
                <Button asChild>
                  <Link href="/app/contacts">
                    <Upload className="mr-2 h-4 w-4" /> {t("contacts_import.view_contacts")}
                  </Link>
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

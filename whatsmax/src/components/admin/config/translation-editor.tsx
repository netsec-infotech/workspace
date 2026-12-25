"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import {
  Download,
  Loader2,
  Save,
  ScanSearch,
  Search,
  Sparkles,
  Upload,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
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

/**
 * Flat-dictionary translation editor for one locale. Ports the Admin/Locales
 * translation table + TranslationController (bulkUpdate / autoTranslateMissing)
 * and the I18nScanCommand key scan.
 *
 * Loads GET /api/admin/locales/[code]/strings, edits inline, and persists dirty
 * rows with POST /api/admin/translations/bulk — stored as DB overrides on top
 * of the shipped bundle, live on the next request. Auto-translate posts to
 * /api/admin/translations/auto; scan/export/import to their sibling routes.
 */

interface TranslationRow {
  flat_key: string
  group: string
  key: string
  value: string
  en_value: string
}

export interface LocaleOption {
  code: string
  name: string
}

interface ScanReport {
  files_scanned: number
  keys_in_source: number
  keys_in_english: number
  missing_in_english: { key: string; usages: { file: string; line: number }[] }[]
  untranslated: string[]
  locale: string | null
  message?: string
}

export function TranslationEditor({
  locales,
  defaultLocale = "en",
}: {
  locales: LocaleOption[]
  defaultLocale?: string
}) {
  const [locale, setLocale] = useState(
    locales.find((l) => l.code !== "en")?.code ?? defaultLocale
  )
  const [group, setGroup] = useState<string>("all")
  const [search, setSearch] = useState("")
  const [missingOnly, setMissingOnly] = useState(false)

  const [rows, setRows] = useState<TranslationRow[]>([])
  const [groups, setGroups] = useState<string[]>([])
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [translating, setTranslating] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [importing, setImporting] = useState(false)
  const [report, setReport] = useState<ScanReport | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setEdits({})
    try {
      const params = new URLSearchParams()
      if (group !== "all") params.set("group", group)
      if (search.trim()) params.set("search", search.trim())
      if (missingOnly) params.set("missing", "1")
      const res = await fetch(
        `/api/admin/locales/${encodeURIComponent(locale)}/strings?${params.toString()}`
      )
      if (!res.ok) throw new Error("Failed to load translations.")
      const json = (await res.json()) as {
        translations: TranslationRow[]
        groups: string[]
      }
      setRows(json.translations)
      setGroups(json.groups)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load translations.")
    } finally {
      setLoading(false)
    }
  }, [locale, group, search, missingOnly])

  useEffect(() => {
    // Defer to a timer so the setState calls inside `load` run in a callback
    // rather than synchronously in the effect body (react-hooks/set-state-in-effect).
    const t = setTimeout(() => {
      void load()
    }, 0)
    return () => clearTimeout(t)
  }, [load])

  const dirtyCount = useMemo(() => Object.keys(edits).length, [edits])

  const setValue = (flatKey: string, value: string) => {
    setEdits((prev) => {
      const row = rows.find((r) => r.flat_key === flatKey)
      const next = { ...prev }
      if (row && row.value === value) delete next[flatKey]
      else next[flatKey] = value
      return next
    })
  }

  const saveAll = async () => {
    if (dirtyCount === 0) return
    setSaving(true)
    try {
      const translations = Object.entries(edits).map(([flat_key, value]) => ({
        flat_key,
        value,
      }))
      const res = await fetch("/api/admin/translations/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale, translations }),
      })
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        throw new Error(j.message ?? "Save failed.")
      }
      const j = (await res.json()) as { message: string }
      toast.success(j.message)
      // Reflect saved values locally.
      setRows((prev) =>
        prev.map((r) => (edits[r.flat_key] !== undefined ? { ...r, value: edits[r.flat_key] } : r))
      )
      setEdits({})
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed.")
    } finally {
      setSaving(false)
    }
  }

  const autoTranslate = async () => {
    if (locale === "en") {
      toast.info("English is the source language.")
      return
    }
    setTranslating(true)
    try {
      const res = await fetch("/api/admin/translations/auto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale }),
      })
      const j = (await res.json().catch(() => ({}))) as { message?: string }
      if (!res.ok) throw new Error(j.message ?? "Auto-translate failed.")
      toast.success(j.message ?? "Done.")
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Auto-translate failed.")
    } finally {
      setTranslating(false)
    }
  }

  // I18nScanCommand: report keys used in source that English lacks, plus the
  // ones still untranslated in the selected locale.
  const scanKeys = async () => {
    setScanning(true)
    try {
      const res = await fetch(
        `/api/admin/translations/scan?locale=${encodeURIComponent(locale)}`
      )
      const j = (await res.json().catch(() => ({}))) as ScanReport & { message?: string }
      if (!res.ok) throw new Error(j.message ?? "Scan failed.")
      setReport(j)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Scan failed.")
    } finally {
      setScanning(false)
    }
  }

  const syncKeys = async () => {
    setSyncing(true)
    try {
      const res = await fetch("/api/admin/translations/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale, sync: true }),
      })
      const j = (await res.json().catch(() => ({}))) as ScanReport & { message?: string }
      if (!res.ok) throw new Error(j.message ?? "Sync failed.")
      toast.success(j.message ?? "Keys added.")
      setReport(j)
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sync failed.")
    } finally {
      setSyncing(false)
    }
  }

  const exportJson = () => {
    window.open(
      `/api/admin/translations/export?locale=${encodeURIComponent(locale)}`,
      "_blank",
      "noopener"
    )
  }

  const importJson = async (file: File | undefined) => {
    if (!file) return
    setImporting(true)
    try {
      let parsed: unknown
      try {
        parsed = JSON.parse(await file.text())
      } catch {
        throw new Error("The file is not valid JSON.")
      }
      const res = await fetch("/api/admin/translations/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale, translations: parsed }),
      })
      const j = (await res.json().catch(() => ({}))) as { message?: string }
      if (!res.ok) throw new Error(j.message ?? "Import failed.")
      toast.success(j.message ?? "Imported.")
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Import failed.")
    } finally {
      setImporting(false)
      if (fileInput.current) fileInput.current.value = ""
    }
  }

  const isMissing = (r: TranslationRow) => {
    const v = edits[r.flat_key] ?? r.value
    return v === "" || (locale !== "en" && v === r.en_value)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label>Language</Label>
          <Select value={locale} onValueChange={setLocale}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {locales.map((l) => (
                <SelectItem key={l.code} value={l.code}>
                  {l.name} ({l.code})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label>Namespace</Label>
          <Select value={group} onValueChange={setGroup}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All namespaces</SelectItem>
              {groups.map((g) => (
                <SelectItem key={g} value={g}>
                  {g}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label>Search</Label>
          <div className="relative">
            <Search className="text-muted-foreground absolute top-2.5 left-2 h-4 w-4" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="key or text…"
              className="w-56 pl-8"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 pb-2">
          <Switch id="missing" checked={missingOnly} onCheckedChange={setMissingOnly} />
          <Label htmlFor="missing">Missing only</Label>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2 pb-1">
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => void importJson(e.target.files?.[0])}
          />
          <Button variant="outline" size="sm" onClick={scanKeys} disabled={scanning}>
            {scanning ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <ScanSearch className="mr-2 h-4 w-4" />
            )}
            Scan keys
          </Button>
          <Button variant="outline" size="sm" onClick={exportJson}>
            <Download className="mr-2 h-4 w-4" />
            Export JSON
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileInput.current?.click()}
            disabled={importing}
          >
            {importing ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Upload className="mr-2 h-4 w-4" />
            )}
            Import JSON
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={autoTranslate}
            disabled={translating || locale === "en"}
          >
            {translating ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="mr-2 h-4 w-4" />
            )}
            Auto-translate missing
          </Button>
          <Button size="sm" onClick={saveAll} disabled={saving || dirtyCount === 0}>
            {saving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Save{dirtyCount > 0 ? ` (${dirtyCount})` : ""}
          </Button>
        </div>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[28%]">Key</TableHead>
              <TableHead className="w-[32%]">English</TableHead>
              <TableHead>Translation</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={3} className="text-muted-foreground py-10 text-center">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} className="text-muted-foreground py-10 text-center">
                  No translations match your filters.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r) => (
                <TableRow key={r.flat_key}>
                  <TableCell className="align-top">
                    <div className="font-mono text-xs">{r.flat_key}</div>
                    {isMissing(r) && (
                      <Badge
                        variant="outline"
                        className="mt-1 text-[10px] text-amber-700 dark:text-amber-400"
                      >
                        missing
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground align-top text-sm">
                    {r.en_value}
                  </TableCell>
                  <TableCell className="align-top">
                    <Input
                      value={edits[r.flat_key] ?? r.value}
                      onChange={(e) => setValue(r.flat_key, e.target.value)}
                      className={edits[r.flat_key] !== undefined ? "border-brand" : ""}
                    />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={report !== null} onOpenChange={(open) => !open && setReport(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Translation key report</DialogTitle>
            <DialogDescription>
              {report
                ? `${report.keys_in_source} keys used across ${report.files_scanned} source files; ` +
                  `${report.keys_in_english} keys in English.`
                : null}
            </DialogDescription>
          </DialogHeader>
          {report && (
            <div className="space-y-4">
              <section className="space-y-2">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-semibold">Missing from English</h4>
                  <Badge variant={report.missing_in_english.length ? "destructive" : "secondary"}>
                    {report.missing_in_english.length}
                  </Badge>
                </div>
                {report.missing_in_english.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    Every key used in source exists in the English dictionary.
                  </p>
                ) : (
                  <ScrollArea className="h-48 rounded-md border p-2">
                    <ul className="space-y-1 text-xs">
                      {report.missing_in_english.map((m) => (
                        <li key={m.key}>
                          <span className="font-mono">{m.key}</span>
                          <span className="text-muted-foreground">
                            {" "}
                            — {m.usages.map((u) => `${u.file}:${u.line}`).join(", ")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </ScrollArea>
                )}
              </section>
              {report.locale && report.locale !== "en" && (
                <section className="space-y-2">
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-semibold">
                      Untranslated in {report.locale.toUpperCase()}
                    </h4>
                    <Badge variant={report.untranslated.length ? "outline" : "secondary"}>
                      {report.untranslated.length}
                    </Badge>
                  </div>
                  {report.untranslated.length > 0 && (
                    <ScrollArea className="h-40 rounded-md border p-2">
                      <ul className="space-y-1 font-mono text-xs">
                        {report.untranslated.map((k) => (
                          <li key={k}>{k}</li>
                        ))}
                      </ul>
                    </ScrollArea>
                  )}
                </section>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReport(null)}>
              Close
            </Button>
            <Button
              onClick={syncKeys}
              disabled={syncing || !report || report.missing_in_english.length === 0}
            >
              {syncing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Add missing keys
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

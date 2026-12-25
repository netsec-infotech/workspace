"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Trans, useTranslation } from "react-i18next"
import { toast } from "sonner"
import {
  ArrowLeft,
  Plus,
  Trash2,
  Globe,
  FileText,
  Type,
  Upload,
  HelpCircle,
  CheckCircle2,
  Clock,
  Zap,
  AlertCircle,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import { EmptyState } from "@/components/empty-state"

type SourceType = "url" | "file" | "text" | "sitemap" | "faq"

export interface DocumentRow {
  id: number
  uuid: string
  source_type: string
  source_ref: string | null
  title: string | null
  status: string
  tokens: number
  created_at: string
}

// Icons + label keys mirror SOURCE_TYPES in Pages/AI/KnowledgeBases/Show.jsx.
const SOURCE_ICONS: Record<string, typeof Globe> = {
  url: Globe,
  file: Upload,
  text: Type,
  sitemap: Globe,
  faq: HelpCircle,
}

const SOURCE_LABEL_KEYS: Record<string, string> = {
  url: "ai.source_url",
  file: "ai.source_file",
  text: "ai.source_text",
  sitemap: "ai.source_sitemap",
  faq: "ai.source_faq",
}

const STATUS_VARIANT: Record<
  string,
  { variant: "default" | "secondary" | "destructive" | "outline"; icon: typeof Clock }
> = {
  indexed: { variant: "default", icon: CheckCircle2 },
  pending: { variant: "secondary", icon: Clock },
  indexing: { variant: "outline", icon: Zap },
  error: { variant: "destructive", icon: AlertCircle },
}

// Same keys as Laravel's `ai.doc_status_${doc.status}` lookups.
const DOC_STATUS_KEYS: Record<string, string> = {
  indexed: "ai.doc_status_indexed",
  pending: "ai.doc_status_pending",
  indexing: "ai.doc_status_indexing",
  error: "ai.doc_status_error",
}

const FILE_ACCEPT = ".pdf,.txt,.md,.csv,.docx,.doc,.xlsx,.xls,.json"
const FILE_MAX_MB = 20
const FILE_MAX_BYTES = FILE_MAX_MB * 1024 * 1024

/** Stored bodies / FAQ JSON are not meaningful to show under the title. */
function displayRef(doc: DocumentRow): string | null {
  if (!doc.source_ref) return null
  if (doc.source_type === "url" || doc.source_type === "sitemap") return doc.source_ref
  if (doc.source_type === "text" && !doc.source_ref.startsWith("@stored:")) {
    return doc.source_ref
  }
  return null
}

interface FaqPair {
  question: string
  answer: string
}

export function KnowledgeBaseDetailClient({
  kb,
  documents,
}: {
  kb: { uuid: string; name: string; status: string }
  documents: DocumentRow[]
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<DocumentRow | null>(null)

  const [sourceType, setSourceType] = useState<SourceType>("url")
  const [title, setTitle] = useState("")
  const [sourceRef, setSourceRef] = useState("")
  const [text, setText] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [reindexing, setReindexing] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [faqPairs, setFaqPairs] = useState<FaqPair[]>([
    { question: "", answer: "" },
  ])

  function resetForm() {
    setSourceType("url")
    setTitle("")
    setSourceRef("")
    setText("")
    setFile(null)
    setFaqPairs([{ question: "", answer: "" }])
  }

  // Indexing runs on the queue — refresh while anything is still in flight.
  const inFlight = documents.some(
    (d) => d.status === "pending" || d.status === "indexing"
  )
  useEffect(() => {
    if (!inFlight) return
    const timer = setInterval(() => router.refresh(), 4000)
    return () => clearInterval(timer)
  }, [inFlight, router])

  function pickFile(next: File | null | undefined) {
    if (!next) return
    if (next.size > FILE_MAX_BYTES) {
      toast.error(t("ai.file_too_large", { max: FILE_MAX_MB }))
      return
    }
    setFile(next)
  }

  async function addDocument() {
    setSubmitting(true)
    let res: Response
    if (sourceType === "file") {
      // Real multipart upload (AiKnowledgeBaseController@addDocument `file`).
      const form = new FormData()
      form.append("source_type", "file")
      if (title.trim()) form.append("title", title.trim())
      if (file) form.append("file", file)
      res = await fetch(`/api/app/ai/knowledge-bases/${kb.uuid}/documents`, {
        method: "POST",
        body: form,
      })
    } else {
      const payload: Record<string, unknown> = {
        source_type: sourceType,
        title: title || undefined,
      }
      if (sourceType === "text") {
        payload.text = text
      } else if (sourceType === "faq") {
        payload.faq = faqPairs.filter((p) => p.question.trim() || p.answer.trim())
      } else {
        payload.source_ref = sourceRef.trim()
      }
      res = await fetch(`/api/app/ai/knowledge-bases/${kb.uuid}/documents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
    }
    setSubmitting(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(
        b?.errors?.file?.[0] || b?.message || t("ai.document_add_failed")
      )
      return
    }
    toast.success(t("ai.document_queued"))
    resetForm()
    setOpen(false)
    router.refresh()
  }

  async function remove(doc: DocumentRow) {
    const res = await fetch(
      `/api/app/ai/knowledge-bases/${kb.uuid}/documents/${doc.uuid}`,
      { method: "DELETE" }
    )
    if (res.ok) {
      toast.success(t("ai.document_removed"))
      router.refresh()
    } else {
      toast.error(t("ai.document_remove_failed"))
    }
    setDeleteTarget(null)
  }

  async function reindex(doc: DocumentRow) {
    setReindexing(doc.uuid)
    const res = await fetch(
      `/api/app/ai/knowledge-bases/${kb.uuid}/documents/${doc.uuid}/reindex`,
      { method: "POST" }
    )
    setReindexing(null)
    if (res.ok) {
      toast.success(t("ai.reindex_queued"))
      router.refresh()
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("ai.reindex_failed"))
    }
  }

  const totalTokens = documents.reduce((s, d) => s + d.tokens, 0)
  const indexedCount = documents.filter((d) => d.status === "indexed").length

  const canSubmit =
    sourceType === "text"
      ? text.trim().length > 0
      : sourceType === "faq"
        ? faqPairs.some((p) => p.question.trim() || p.answer.trim())
        : sourceType === "file"
          ? file !== null
          : sourceRef.trim().length > 0

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" className="h-9 w-9" asChild>
          <Link href="/app/ai/knowledge-bases" aria-label={t("common.back")}>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-semibold tracking-tight">
            {kb.name}
          </h1>
        </div>
        <Button onClick={() => setOpen(true)}>
          <Plus className="mr-2 h-4 w-4" /> {t("ai.add_document")}
        </Button>
      </div>

      {documents.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: t("ai.total_documents"), value: documents.length },
            { label: t("ai.indexed"), value: indexedCount },
            { label: t("ai.total_tokens"), value: totalTokens.toLocaleString() },
          ].map((s) => (
            <Card key={s.label}>
              <CardContent className="p-4">
                <p className="text-xl font-bold leading-none">{s.value}</p>
                <p className="text-muted-foreground mt-1 text-xs">{s.label}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {documents.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={t("ai.docs_empty_title")}
          description={t("ai.docs_empty_description")}
          action={
            <Button onClick={() => setOpen(true)}>
              <Plus className="mr-2 h-4 w-4" /> {t("ai.add_first_document")}
            </Button>
          }
        />
      ) : (
        <div className="bg-card shadow-soft overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("ai.col_document")}</TableHead>
                <TableHead>{t("ai.col_type")}</TableHead>
                <TableHead>{t("ai.col_status")}</TableHead>
                <TableHead className="text-right">{t("ai.col_tokens")}</TableHead>
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {documents.map((doc) => {
                const TypeIcon = SOURCE_ICONS[doc.source_type] ?? FileText
                const typeLabel = t(
                  SOURCE_LABEL_KEYS[doc.source_type] ?? "ai.source_file"
                )
                const status =
                  STATUS_VARIANT[doc.status] ?? STATUS_VARIANT.pending
                const StatusIcon = status.icon
                const statusLabel = t(
                  DOC_STATUS_KEYS[doc.status] ?? "ai.doc_status_pending"
                )
                return (
                  <TableRow key={doc.uuid}>
                    <TableCell className="max-w-xs">
                      <p className="truncate font-medium">
                        {doc.title || displayRef(doc) || "—"}
                      </p>
                      {doc.title && displayRef(doc) && (
                        <p className="text-muted-foreground truncate text-xs">
                          {displayRef(doc)}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
                        <TypeIcon className="h-3 w-3" /> {typeLabel}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={status.variant}
                        className="gap-1"
                        title={
                          doc.status === "error"
                            ? t("ai.doc_status_error_hint")
                            : undefined
                        }
                      >
                        <StatusIcon className="h-3 w-3" /> {statusLabel}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {doc.tokens.toLocaleString()}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          title={t("ai.reindex")}
                          aria-label={t("ai.reindex_document")}
                          disabled={reindexing === doc.uuid}
                          onClick={() => reindex(doc)}
                        >
                          <RefreshCw
                            className={`h-4 w-4 ${reindexing === doc.uuid ? "animate-spin" : ""}`}
                          />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label={t("ai.remove_document")}
                          onClick={() => setDeleteTarget(doc)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Add document dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("ai.add_document")}</DialogTitle>
          </DialogHeader>
          <Tabs
            value={sourceType}
            onValueChange={(v) => setSourceType(v as SourceType)}
          >
            <TabsList className="grid w-full grid-cols-5">
              <TabsTrigger value="url">{t("ai.source_url")}</TabsTrigger>
              <TabsTrigger value="file">{t("ai.source_file")}</TabsTrigger>
              <TabsTrigger value="text">{t("ai.source_text")}</TabsTrigger>
              <TabsTrigger value="sitemap">{t("ai.source_sitemap")}</TabsTrigger>
              <TabsTrigger value="faq">{t("ai.source_faq")}</TabsTrigger>
            </TabsList>

            <TabsContent value="url" className="space-y-3 pt-3">
              <div className="space-y-2">
                <Label>{t("ai.source_url")}</Label>
                <Input
                  type="url"
                  value={sourceRef}
                  onChange={(e) => setSourceRef(e.target.value)}
                  placeholder="https://example.com/help"
                />
              </div>
            </TabsContent>

            <TabsContent value="file" className="space-y-3 pt-3">
              <div
                role="button"
                tabIndex={0}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragOver(true)
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragOver(false)
                  pickFile(e.dataTransfer.files?.[0])
                }}
                onClick={() => fileRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    fileRef.current?.click()
                  }
                }}
                className={`cursor-pointer rounded-lg border-2 border-dashed p-6 text-center transition ${
                  dragOver
                    ? "border-primary bg-primary/5"
                    : "border-input hover:border-primary/60"
                }`}
              >
                <input
                  ref={fileRef}
                  type="file"
                  accept={FILE_ACCEPT}
                  className="hidden"
                  onChange={(e) => {
                    pickFile(e.target.files?.[0])
                    e.target.value = ""
                  }}
                />
                <Upload className="text-muted-foreground mx-auto mb-2 h-6 w-6" />
                {file ? (
                  <>
                    <p className="text-brand truncate text-sm font-medium">{file.name}</p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      {t("ai.file_selected_hint", {
                        size: (file.size / 1024).toFixed(0),
                      })}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-muted-foreground text-sm">
                      <Trans
                        i18nKey="ai.drop_a_file_or_browse"
                        components={{ 1: <span className="text-brand font-medium" /> }}
                      />
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      {t("ai.file_types_hint")}
                    </p>
                  </>
                )}
              </div>
            </TabsContent>

            <TabsContent value="text" className="space-y-3 pt-3">
              <div className="space-y-2">
                <Label>{t("ai.text_content")}</Label>
                <Textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={6}
                  placeholder={t("ai.text_content_placeholder")}
                />
              </div>
            </TabsContent>

            <TabsContent value="sitemap" className="space-y-3 pt-3">
              <div className="space-y-2">
                <Label>{t("ai.sitemap_url")}</Label>
                <Input
                  type="url"
                  value={sourceRef}
                  onChange={(e) => setSourceRef(e.target.value)}
                  placeholder="https://example.com/sitemap.xml"
                />
                <p className="text-muted-foreground text-xs">{t("ai.sitemap_hint")}</p>
              </div>
            </TabsContent>

            <TabsContent value="faq" className="space-y-3 pt-3">
              <Label>{t("ai.questions_and_answers")}</Label>
              <div className="max-h-60 space-y-3 overflow-y-auto pr-1">
                {faqPairs.map((pair, i) => (
                  <div
                    key={i}
                    className="bg-muted/40 space-y-2 rounded-lg border p-3"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground w-5 shrink-0 text-xs font-semibold">
                        Q{i + 1}
                      </span>
                      <Input
                        value={pair.question}
                        onChange={(e) =>
                          setFaqPairs((prev) =>
                            prev.map((p, idx) =>
                              idx === i ? { ...p, question: e.target.value } : p
                            )
                          )
                        }
                        placeholder={t("ai.faq_question_placeholder")}
                        className="h-8 text-sm"
                      />
                      {faqPairs.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 shrink-0"
                          aria-label={t("common.remove")}
                          onClick={() =>
                            setFaqPairs((prev) =>
                              prev.filter((_, idx) => idx !== i)
                            )
                          }
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="text-muted-foreground mt-1.5 w-5 shrink-0 text-xs font-semibold">
                        A
                      </span>
                      <Textarea
                        value={pair.answer}
                        onChange={(e) =>
                          setFaqPairs((prev) =>
                            prev.map((p, idx) =>
                              idx === i ? { ...p, answer: e.target.value } : p
                            )
                          )
                        }
                        rows={2}
                        placeholder={t("ai.faq_answer_placeholder")}
                        className="text-sm"
                      />
                    </div>
                  </div>
                ))}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() =>
                  setFaqPairs((prev) => [...prev, { question: "", answer: "" }])
                }
              >
                {t("ai.add_another_qa")}
              </Button>
            </TabsContent>
          </Tabs>

          {sourceType !== "faq" && (
            <div className="space-y-2">
              <Label>
                {t("ai.title_label")}{" "}
                <span className="text-muted-foreground font-normal">
                  ({t("common.optional")})
                </span>
              </Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("ai.title_placeholder")}
              />
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={addDocument} disabled={submitting || !canSubmit}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {submitting
                ? t("ai.adding")
                : sourceType === "file"
                  ? t("ai.upload_and_index")
                  : t("ai.add_and_index")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm — simple inline confirm dialog */}
      <Dialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("ai.remove_document_confirm")}</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground text-sm">
            {t("ai.remove_document_description")}
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleteTarget && remove(deleteTarget)}
            >
              {t("common.remove")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

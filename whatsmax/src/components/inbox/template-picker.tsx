"use client"

import { useEffect, useRef, useState } from "react"
import { Image as ImageIcon, LayoutTemplate, Loader2, Send, X } from "lucide-react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { WaText } from "./message-bubble"

interface TemplateComponent {
  type: string
  format?: string
  text?: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [k: string]: any
}

interface Template {
  id: number
  name: string
  language: string
  category: string
  components: TemplateComponent[] | null
}

function extractVars(components: TemplateComponent[] | null): string[] {
  const body = components?.find((c) => c.type === "BODY")
  const text = body?.text ?? ""
  const matches = [...text.matchAll(/\{\{(\d+)\}\}/g)]
  return [...new Set(matches.map((m) => m[1]))].sort((a, b) => Number(a) - Number(b))
}

function resolveBody(text: string, vars: Record<string, string>) {
  return text.replace(/\{\{(\d+)\}\}/g, (_, i) => vars[i] ?? `{{${i}}}`)
}

interface HeaderMedia {
  file: File
  previewUrl: string | null
  mediaId: string | null
  uploading: boolean
}

export function TemplatePicker({
  conversationUuid,
  onSent,
  onClose,
}: {
  conversationUuid: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onSent: (msg: any) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  const headerFileRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState("")
  const [templates, setTemplates] = useState<Template[]>([])
  const [loading, setLoading] = useState(true)
  const [picked, setPicked] = useState<Template | null>(null)
  const [vars, setVars] = useState<Record<string, string>>({})
  const [headerMedia, setHeaderMedia] = useState<HeaderMedia | null>(null)
  const [uploadError, setUploadError] = useState("")
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState("")

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener("mousedown", h)
    return () => document.removeEventListener("mousedown", h)
  }, [onClose])

  useEffect(() => {
    // InboxController@templates — APPROVED templates only (Show.jsx:1053).
    fetch("/api/app/inbox/templates")
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setTemplates(Array.isArray(d) ? d : []))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const filtered = templates.filter((tpl) => tpl.name.toLowerCase().includes(query.toLowerCase()))

  function pickTemplate(tpl: Template) {
    const varIds = extractVars(tpl.components)
    setPicked(tpl)
    setVars(Object.fromEntries(varIds.map((id) => [id, ""])))
    setHeaderMedia(null)
    setUploadError("")
  }

  const headerComp = picked?.components?.find((c) => c.type === "HEADER")
  const headerFormat = headerComp?.format ?? null

  async function handleHeaderFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : null
    setHeaderMedia({ file, previewUrl, mediaId: null, uploading: true })
    setUploadError("")
    const fd = new FormData()
    fd.append("file", file)
    try {
      const r = await fetch(`/api/app/inbox/${conversationUuid}/upload-media`, {
        method: "POST",
        body: fd,
      })
      const data = await r.json()
      if (!r.ok) throw new Error(data?.error || data?.message || t("inbox.upload_failed"))
      setHeaderMedia((prev) =>
        prev ? { ...prev, mediaId: data.media_id, previewUrl: data.preview_url ?? prev.previewUrl, uploading: false } : prev
      )
    } catch (err) {
      setUploadError((err as Error).message)
      setHeaderMedia((prev) => (prev ? { ...prev, uploading: false } : prev))
    }
    e.target.value = ""
  }

  async function handleSend() {
    if (!picked) return
    setSendError("")
    setSending(true)

    const bodyComp = picked.components?.find((c) => c.type === "BODY")
    const bodyText = bodyComp?.text ?? picked.name
    const resolvedBody = resolveBody(bodyText, vars)
    const varIds = extractVars(picked.components)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const components: any[] = []

    if (headerFormat && headerFormat !== "TEXT" && headerMedia?.mediaId) {
      const typeMap: Record<string, string> = { IMAGE: "image", VIDEO: "video", DOCUMENT: "document" }
      const mediaType = typeMap[headerFormat] ?? "image"
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mediaObj: any = { id: headerMedia.mediaId }
      if (headerMedia.previewUrl) mediaObj.preview_url = headerMedia.previewUrl
      components.push({ type: "header", parameters: [{ type: mediaType, [mediaType]: mediaObj }] })
    }

    if (varIds.length > 0) {
      components.push({
        type: "body",
        parameters: varIds.map((id) => ({ type: "text", text: vars[id] ?? "" })),
      })
    }

    const definition = (picked.components ?? []).map((comp) => {
      const ct = (comp.type ?? "").toUpperCase()
      if (ct === "HEADER" && headerFormat && headerFormat !== "TEXT" && headerMedia?.mediaId) {
        const typeMap: Record<string, string> = { IMAGE: "image", VIDEO: "video", DOCUMENT: "document" }
        const mediaType = typeMap[headerFormat] ?? "image"
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const mediaObj: any = { id: headerMedia.mediaId }
        if (headerMedia.previewUrl) mediaObj.preview_url = headerMedia.previewUrl
        return { ...comp, parameters: [{ type: mediaType, [mediaType]: mediaObj }] }
      }
      if (ct === "BODY" && varIds.length > 0) {
        return { ...comp, parameters: varIds.map((id) => ({ type: "text", text: vars[id] ?? "" })) }
      }
      return comp
    })

    try {
      const r = await fetch(`/api/app/inbox/${conversationUuid}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: resolvedBody,
          type: "template",
          payload: {
            template: { name: picked.name, language: picked.language ?? "en", components, definition },
          },
        }),
      })
      const data = await r.json()
      if (!r.ok) throw new Error(data?.message || data?.error || t("inbox.send_failed"))
      onSent(data?.message)
      onClose()
    } catch (err) {
      setSendError((err as Error).message)
      setSending(false)
    }
  }

  const bodyText = picked ? picked.components?.find((c) => c.type === "BODY")?.text ?? "" : ""
  const preview = picked ? resolveBody(bodyText, vars) : ""
  const varIds = picked ? extractVars(picked.components) : []
  const needsHeader = headerFormat && headerFormat !== "TEXT"
  const headerReady = !needsHeader || (headerMedia?.mediaId && !headerMedia?.uploading)
  const canSend = headerReady && !sending && varIds.every((id) => (vars[id] ?? "").trim() !== "")
  const headerAccept =
    headerFormat === "IMAGE"
      ? "image/*"
      : headerFormat === "VIDEO"
        ? "video/*"
        : headerFormat === "DOCUMENT"
          ? ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
          : "*/*"

  return (
    <div
      ref={ref}
      className="absolute bottom-full mb-2 left-0 right-0 z-50 bg-card border border-border rounded-xl shadow-lg overflow-hidden flex flex-col max-h-[28rem]"
    >
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border shrink-0">
        <LayoutTemplate className="h-4 w-4 text-muted-foreground shrink-0" />
        {!picked ? (
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("inbox.search_templates")}
            className="flex-1 text-sm bg-transparent focus:outline-none placeholder:text-muted-foreground"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPicked(null)}
            className="text-xs text-emerald-700 hover:underline dark:text-emerald-400 flex-1 text-left"
          >
            {t("inbox.back_to_templates")}
          </button>
        )}
        <button type="button" onClick={onClose} className="text-muted-foreground hover:text-foreground shrink-0">
          <X className="h-4 w-4" />
        </button>
      </div>

      {!picked && (
        <div className="overflow-y-auto flex-1">
          {loading && <p className="text-xs text-muted-foreground text-center py-6">{t("inbox.loading_templates")}</p>}
          {!loading && filtered.length === 0 && (
            <p className="text-xs text-muted-foreground text-center py-6">{t("inbox.no_approved_templates")}</p>
          )}
          {filtered.map((tpl) => {
            const bodyPreview = tpl.components?.find((c) => c.type === "BODY")?.text ?? ""
            const hdr = tpl.components?.find((c) => c.type === "HEADER")
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => pickTemplate(tpl)}
                className="w-full text-left px-3 py-2.5 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition border-b border-border last:border-0"
              >
                <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                  <span className="text-xs font-semibold text-foreground">{tpl.name}</span>
                  <span className="text-[10px] text-muted-foreground bg-muted rounded px-1.5">{tpl.language}</span>
                  <span className="text-[10px] text-muted-foreground bg-muted rounded px-1.5">{tpl.category}</span>
                  {hdr?.format && hdr.format !== "TEXT" && (
                    <span className="text-[10px] text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 rounded px-1.5 flex items-center gap-0.5">
                      <ImageIcon className="h-2.5 w-2.5" />
                      {hdr.format}
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground line-clamp-2">{bodyPreview || t("inbox.no_body_preview")}</p>
              </button>
            )
          })}
        </div>
      )}

      {picked && (
        <div className="overflow-y-auto flex-1 p-3 space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-foreground">{picked.name}</span>
            <span className="text-[10px] text-muted-foreground bg-muted rounded px-1.5">{picked.language}</span>
            {needsHeader && (
              <span className="text-[10px] text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 rounded px-1.5">
                {t("inbox.format_header", { format: headerFormat })}
              </span>
            )}
          </div>

          {needsHeader && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                {t("inbox.header_label", { format: headerFormat })}{" "}
                <span className="text-red-700 dark:text-red-400">{t("inbox.required")}</span>
              </p>
              <input ref={headerFileRef} type="file" accept={headerAccept} className="hidden" onChange={handleHeaderFile} />
              {!headerMedia ? (
                <button
                  type="button"
                  onClick={() => headerFileRef.current?.click()}
                  className="w-full rounded-xl border-2 border-dashed border-input py-4 flex flex-col items-center gap-1.5 text-muted-foreground hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-400 transition"
                >
                  <ImageIcon className="h-6 w-6" />
                  <span className="text-xs">{t("inbox.click_to_upload", { format: headerFormat?.toLowerCase() })}</span>
                </button>
              ) : (
                <div className="rounded-xl border border-border overflow-hidden">
                  {headerMedia.previewUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={headerMedia.previewUrl} alt="header preview" className="w-full h-32 object-cover" />
                  )}
                  <div className="flex items-center gap-2 px-3 py-2 bg-muted/50">
                    {headerMedia.uploading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin text-emerald-700 dark:text-emerald-400" />
                        <span className="text-xs text-muted-foreground">{t("inbox.uploading")}</span>
                      </>
                    ) : headerMedia.mediaId ? (
                      <span className="text-xs text-green-700 dark:text-green-400 font-medium flex-1">{t("inbox.uploaded")}</span>
                    ) : (
                      <span className="text-xs text-red-700 dark:text-red-400 flex-1">{t("inbox.upload_failed")}</span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setHeaderMedia(null)
                        setUploadError("")
                      }}
                      className="text-muted-foreground hover:text-red-700 dark:hover:text-red-400"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
              {uploadError && <p className="text-xs text-red-700 dark:text-red-400 mt-1">{uploadError}</p>}
            </div>
          )}

          {varIds.length > 0 && (
            <div className="space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{t("inbox.body_variables")}</p>
              {varIds.map((id) => (
                <div key={id}>
                  <label className="text-xs text-muted-foreground mb-0.5 block">{`{{${id}}}`}</label>
                  <input
                    type="text"
                    value={vars[id] ?? ""}
                    onChange={(e) => setVars((v) => ({ ...v, [id]: e.target.value }))}
                    placeholder={t("inbox.value_for_variable", { token: `{{${id}}}` })}
                    className="w-full rounded-lg border border-input bg-muted/50 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              ))}
            </div>
          )}

          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">{t("inbox.preview")}</p>
            <div className="rounded-xl bg-muted/50 border border-border overflow-hidden">
              {needsHeader && headerMedia?.previewUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={headerMedia.previewUrl} alt="" className="w-full h-24 object-cover" />
              )}
              <div className="p-3 text-xs text-foreground whitespace-pre-wrap max-h-28 overflow-y-auto">
                <WaText text={preview || bodyText} />
              </div>
            </div>
          </div>

          {sendError && (
            <p className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-900/20 rounded-lg px-3 py-2">{sendError}</p>
          )}

          <button
            type="button"
            onClick={handleSend}
            disabled={!canSend}
            className={cn(
              "w-full rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold py-2.5 transition flex items-center justify-center gap-2"
            )}
          >
            {headerMedia?.uploading || sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            {headerMedia?.uploading ? t("inbox.uploading") : sending ? t("inbox.sending") : t("inbox.send")}
          </button>
        </div>
      )}
    </div>
  )
}

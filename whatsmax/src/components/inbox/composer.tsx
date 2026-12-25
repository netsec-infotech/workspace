"use client"

import { useEffect, useRef, useState } from "react"
import {
  AlertTriangle,
  Image as ImageIcon,
  LayoutTemplate,
  Loader2,
  Paperclip,
  Send,
  ShoppingBag,
  Smile,
  X,
} from "lucide-react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { channelCap } from "@/modules/inbox/services/channel-registry"
import { EmojiPicker } from "./emoji-picker"
import { TemplatePicker } from "./template-picker"
import { ProductPicker } from "./product-picker"
import type { InboxMessage } from "./message-bubble"

interface CannedReply {
  id: number
  shortcut: string
  body: string
}

interface ContactLite {
  first_name: string | null
  last_name: string | null
  phone_e164: string | null
  email?: string | null
}

function renderCannedBody(body: string, contact: ContactLite | null) {
  return body.replace(/\{\{contact\.(\w+)\}\}/g, (_, key) => {
    if (key === "name")
      return [contact?.first_name, contact?.last_name].filter(Boolean).join(" ")
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (contact as any)?.[key] ?? ""
  })
}

interface AttachPreview {
  file: File
  url: string
  type: "image" | "document"
}

export function Composer({
  conversationUuid,
  contact,
  channel,
  isWindowOpen,
  hasEcommerceStore = false,
  onSent,
  onError,
}: {
  conversationUuid: string
  contact: ContactLite | null
  /** Conversation channel key — capabilities are read from the channel registry. */
  channel: string
  isWindowOpen: boolean
  /** Share-product is only offered when a store is connected (Show.jsx:2122). */
  hasEcommerceStore?: boolean
  onSent: (msg: InboxMessage | undefined) => void
  onError: (msg: string | null) => void
}) {
  const { t } = useTranslation()
  const cap = channelCap(channel)
  // The 24h window and the template picker are separate capabilities: a channel
  // can have templates without a window, or neither.
  const hasSessionWindow = cap?.requiresSessionWindow ?? false
  const supportsTemplates = cap?.supportsTemplates ?? false
  const [body, setBody] = useState("")
  const [sending, setSending] = useState(false)
  const [showEmoji, setShowEmoji] = useState(false)
  const [showTemplates, setShowTemplates] = useState(false)
  const [showProducts, setShowProducts] = useState(false)
  const [attach, setAttach] = useState<AttachPreview | null>(null)
  const [cannedReplies, setCannedReplies] = useState<CannedReply[]>([])
  const [slashMenu, setSlashMenu] = useState<CannedReply[]>([])
  const fileRef = useRef<HTMLInputElement>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    fetch("/api/app/canned-replies")
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setCannedReplies(Array.isArray(d) ? d : []))
      .catch(() => {})
  }, [])

  // Auto-grow textarea
  useEffect(() => {
    const el = textRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }, [body])

  function pingTyping() {
    if (typingTimer.current) clearTimeout(typingTimer.current)
    fetch(`/api/app/inbox/${conversationUuid}/typing`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_typing: true }),
    }).catch(() => {})
    typingTimer.current = setTimeout(() => {
      fetch(`/api/app/inbox/${conversationUuid}/typing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_typing: false }),
      }).catch(() => {})
    }, 3000)
  }

  function handleChange(value: string) {
    setBody(value)
    pingTyping()
    const match = value.match(/^\/(\w*)$/)
    if (match) {
      const q = match[1].toLowerCase()
      setSlashMenu(cannedReplies.filter((r) => r.shortcut.toLowerCase().startsWith(q)))
    } else {
      setSlashMenu([])
    }
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const isImage = file.type.startsWith("image/")
    setAttach({ file, url: URL.createObjectURL(file), type: isImage ? "image" : "document" })
    e.target.value = ""
  }

  const disabled = hasSessionWindow && !isWindowOpen && !attach

  async function send() {
    if (sending) return
    if (!body.trim() && !attach) return
    setSending(true)
    onError(null)
    fetch(`/api/app/inbox/${conversationUuid}/typing`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_typing: false }),
    }).catch(() => {})

    try {
      let res: Response
      if (attach) {
        const fd = new FormData()
        fd.append("body", body || attach.file.name)
        fd.append("file", attach.file)
        res = await fetch(`/api/app/inbox/${conversationUuid}/upload-media`, {
          method: "POST",
          body: fd,
        })
      } else {
        res = await fetch(`/api/app/inbox/${conversationUuid}/reply`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body, type: "text" }),
        })
      }
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || data?.message || t("inbox.failed_send_message"))
      onSent(data?.message)
      if (data?.error) onError(data.error)
      setBody("")
      setAttach(null)
    } catch (err) {
      onError((err as Error).message)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="border-t border-border bg-card p-3 shrink-0">
      {/* 24h window warning */}
      {hasSessionWindow && !isWindowOpen && (
        <div className="flex items-center gap-2 mb-2 px-3 py-2 bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700 text-amber-700 dark:text-amber-300 text-xs rounded-lg">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {t("inbox.session_closed_warning")}
        </div>
      )}

      {/* Attachment preview */}
      {attach && (
        <div className="mb-2 flex items-center gap-2 bg-muted/50 rounded-xl p-2 border border-border">
          {attach.type === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={attach.url} alt="" className="h-12 w-12 rounded-lg object-cover" />
          ) : (
            <div className="h-12 w-12 rounded-lg bg-muted flex items-center justify-center">
              <Paperclip className="h-5 w-5 text-muted-foreground" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-foreground truncate">{attach.file.name}</p>
            <p className="text-[10px] text-muted-foreground">{(attach.file.size / 1024).toFixed(1)} KB</p>
          </div>
          <button type="button" onClick={() => setAttach(null)} className="text-muted-foreground hover:text-red-700 dark:hover:text-red-400 transition">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Canned reply slash picker */}
      {slashMenu.length > 0 && (
        <div className="mb-2 rounded-xl border border-border bg-card shadow-lg max-h-48 overflow-y-auto">
          {slashMenu.map((reply) => (
            <button
              key={reply.id}
              type="button"
              onClick={() => {
                setBody(renderCannedBody(reply.body, contact))
                setSlashMenu([])
              }}
              className="w-full text-left px-3 py-2 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition border-b border-border last:border-0"
            >
              <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 mr-2">/{reply.shortcut}</span>
              <span className="text-xs text-muted-foreground line-clamp-1">{reply.body}</span>
            </button>
          ))}
        </div>
      )}

      <div className="relative">
        {showEmoji && <EmojiPicker onPick={(e) => setBody((b) => b + e)} onClose={() => setShowEmoji(false)} />}
        {showTemplates && (
          <TemplatePicker
            conversationUuid={conversationUuid}
            onSent={(msg) => {
              onSent(msg)
              setShowTemplates(false)
            }}
            onClose={() => setShowTemplates(false)}
          />
        )}
        {showProducts && (
          <ProductPicker
            conversationUuid={conversationUuid}
            onSent={(msg, err) => {
              onSent(msg)
              if (err) onError(err)
              setShowProducts(false)
            }}
            onClose={() => setShowProducts(false)}
          />
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            send()
          }}
        >
          {/* Toolbar */}
          <div className="flex items-center gap-1 mb-1.5">
            <button
              type="button"
              onClick={() => setShowEmoji((v) => !v)}
              title={t("inbox.emoji")}
              className={cn(
                "p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition",
                showEmoji && "bg-muted text-foreground"
              )}
            >
              <Smile className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              title={t("inbox.attach_file")}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition"
            >
              <Paperclip className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const i = document.createElement("input")
                i.type = "file"
                i.accept = "image/*"
                i.onchange = (ev) => handleFile(ev as unknown as React.ChangeEvent<HTMLInputElement>)
                i.click()
              }}
              title={t("inbox.attach_image")}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition"
            >
              <ImageIcon className="h-4 w-4" />
            </button>
            {supportsTemplates && (
              <button
                type="button"
                onClick={() => setShowTemplates((v) => !v)}
                title={t("inbox.send_template")}
                className={cn(
                  "flex items-center gap-1 p-1.5 rounded-lg text-xs transition",
                  !isWindowOpen
                    ? "bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 dark:bg-amber-900/20 dark:text-amber-400 dark:border-amber-800"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted",
                  showTemplates && "bg-muted"
                )}
              >
                <LayoutTemplate className="h-4 w-4" />
                {!isWindowOpen && <span className="font-medium">{t("inbox.template")}</span>}
              </button>
            )}
            {hasEcommerceStore && (
              <button
                type="button"
                onClick={() => setShowProducts((v) => !v)}
                title={
                  hasSessionWindow && !isWindowOpen
                    ? t("inbox.session_closed_reengage")
                    : t("inbox.share_a_product")
                }
                disabled={hasSessionWindow && !isWindowOpen}
                className={cn(
                  "p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition disabled:cursor-not-allowed disabled:opacity-40",
                  showProducts && "bg-muted text-foreground"
                )}
              >
                <ShoppingBag className="h-4 w-4" />
              </button>
            )}
            <input ref={fileRef} type="file" className="hidden" onChange={handleFile} />
          </div>

          {/* Text + send */}
          <div className="flex gap-2 items-end">
            <textarea
              ref={textRef}
              value={body}
              onChange={(e) => handleChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault()
                  send()
                }
              }}
              placeholder={disabled ? t("inbox.session_closed_placeholder") : t("inbox.type_message_placeholder")}
              rows={2}
              disabled={disabled}
              className="flex-1 rounded-xl border border-input bg-muted/50 px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed"
            />
            <button
              type="submit"
              disabled={sending || (!body.trim() && !attach) || disabled}
              className="self-end rounded-xl bg-emerald-700 p-2.5 text-white hover:bg-emerald-800 disabled:opacity-50 transition"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

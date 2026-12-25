"use client"

import { useEffect, useState } from "react"
import { formatTimeTz } from "@/lib/format-tz"
import { useTimezone } from "@/components/layouts/timezone-provider"
import {
  Loader2,
  Paperclip,
  X,
  AlertTriangle,
  Calendar,
  BarChart2,
  Phone,
  PhoneMissed,
} from "lucide-react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"

/* ───────────────────────── types ───────────────────────── */

/** Webhook/message payloads are arbitrary JSON. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyJson = any

export interface InboxMessage {
  id: number
  direction: string
  type: string
  body: string | null
  status: string
  sent_at: string | null
  payload?: AnyJson
}

/** Brand green (WhatsApp) outbound bubble; neutral inbound. */
const OUT_BUBBLE = "bg-emerald-700 text-white rounded-br-sm"
const IN_BUBBLE =
  "bg-card text-foreground rounded-bl-sm border border-border"

/** Time in the user's timezone (users.timezone), like Laravel's formatTimeTz. */
function fmtTime(iso: string | null, tz: string) {
  if (!iso) return ""
  return formatTimeTz(iso, tz)
}

/** Parse WhatsApp formatting: *bold*, _italic_, ~strike~, `code`, newlines. */
export function WaText({ text, className = "" }: { text?: string | null; className?: string }) {
  if (!text) return null
  const patterns: { re: RegExp; Tag: keyof React.JSX.IntrinsicElements; cls: string }[] = [
    { re: /\*([^*\n]+)\*/g, Tag: "strong", cls: "font-semibold" },
    { re: /_([^_\n]+)_/g, Tag: "em", cls: "italic" },
    { re: /~([^~\n]+)~/g, Tag: "del", cls: "line-through" },
    { re: /`([^`\n]+)`/g, Tag: "code", cls: "font-mono text-[0.85em] bg-black/10 rounded px-0.5" },
  ]
  const segments: React.ReactNode[] = []
  const lines = text.split("\n")
  lines.forEach((line, li) => {
    if (li > 0) segments.push(<br key={`br-${li}`} />)
    let rest = line
    let lk = 0
    while (rest.length > 0) {
      let earliest: (typeof patterns)[number] & { match: RegExpExecArray } | null = null
      let earliestIdx = Infinity
      for (const p of patterns) {
        p.re.lastIndex = 0
        const m = p.re.exec(rest)
        if (m && m.index < earliestIdx) {
          earliest = { ...p, match: m }
          earliestIdx = m.index
        }
      }
      if (!earliest) {
        segments.push(<span key={`s-${li}-${lk++}`}>{rest}</span>)
        break
      }
      if (earliest.match.index > 0) {
        segments.push(<span key={`s-${li}-${lk++}`}>{rest.slice(0, earliest.match.index)}</span>)
      }
      const { Tag, cls, match } = earliest
      segments.push(
        <Tag key={`t-${li}-${lk++}`} className={cls}>
          {match[1]}
        </Tag>
      )
      rest = rest.slice(earliest.match.index + match[0].length)
    }
  })
  return <span className={className}>{segments}</span>
}

/* ─────────────────────── media renderers ─────────────────────── */

function MediaImage({ src, alt }: { src: string | null; alt?: string }) {
  const { t } = useTranslation()
  const [loaded, setLoaded] = useState(false)
  const [errored, setErrored] = useState(false)
  const [open, setOpen] = useState(false)
  if (!src || errored)
    return <span className="text-xs opacity-85 italic">{t("inbox.image_unavailable")}</span>
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative block rounded-xl overflow-hidden mb-1 bg-black/10 min-h-[80px] cursor-zoom-in"
        title={t("inbox.view_full_size")}
      >
        {!loaded && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin opacity-40" />
          </div>
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt || "image"}
          onLoad={() => setLoaded(true)}
          onError={() => setErrored(true)}
          className={cn(
            "max-w-full max-h-72 object-contain rounded-xl transition-opacity",
            loaded ? "opacity-100" : "opacity-0"
          )}
        />
      </button>
      {open && (
        <ImageLightbox
          images={[{ id: 0, src, caption: alt || "" }]}
          index={0}
          onClose={() => setOpen(false)}
          onIndex={() => {}}
        />
      )}
    </>
  )
}

function MediaVideo({ src }: { src: string | null }) {
  const { t } = useTranslation()
  if (!src) return <span className="text-xs opacity-85 italic">{t("inbox.video_unavailable")}</span>
  return <video src={src} controls className="rounded-xl max-w-full max-h-64 mb-1 bg-black" />
}

function MediaAudio({ src }: { src: string | null }) {
  const { t } = useTranslation()
  if (!src) return <span className="text-xs opacity-85 italic">{t("inbox.audio_unavailable")}</span>
  return <audio src={src} controls className="w-full min-w-[200px] mb-1" />
}

function MediaDocument({
  src,
  filename,
  isOut,
}: {
  src: string | null
  filename?: string
  isOut?: boolean
}) {
  const { t } = useTranslation()
  return (
    <a
      href={src ?? "#"}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "flex items-center gap-2.5 rounded-xl px-3 py-2.5 mb-1 transition",
        isOut
          ? "bg-white/20 hover:bg-white/30"
          : "bg-muted hover:bg-border"
      )}
    >
      <div
        className={cn(
          "h-9 w-9 rounded-lg flex items-center justify-center shrink-0",
          isOut ? "bg-white/20" : "bg-muted"
        )}
      >
        <Paperclip className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium truncate">{filename || t("inbox.document")}</p>
        <p className="text-[10px] opacity-85">{t("inbox.tap_to_open")}</p>
      </div>
    </a>
  )
}

interface LightboxImage {
  id: number
  src: string
  caption?: string
}

export function ImageLightbox({
  images,
  index,
  onClose,
  onIndex,
}: {
  images: LightboxImage[]
  index: number
  onClose: () => void
  onIndex: (i: number) => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
      else if (e.key === "ArrowLeft") onIndex((index - 1 + images.length) % images.length)
      else if (e.key === "ArrowRight") onIndex((index + 1) % images.length)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [index, images.length, onClose, onIndex])

  const current = images[index]
  const go = (delta: number) => onIndex((index + delta + images.length) % images.length)

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center" onClick={onClose}>
      <button type="button" onClick={onClose} className="absolute top-4 right-4 text-white/80 hover:text-white">
        <X className="h-6 w-6" />
      </button>
      {images.length > 1 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            go(-1)
          }}
          className="absolute left-3 md:left-6 text-white/70 hover:text-white text-4xl leading-none px-2"
        >
          ‹
        </button>
      )}
      <figure className="flex flex-col items-center" onClick={(e) => e.stopPropagation()}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={current.src} alt="image" className="max-w-[90vw] max-h-[80vh] object-contain rounded" />
        {current.caption && (
          <figcaption className="mt-3 text-sm text-white/80 max-w-[80vw] text-center">
            {current.caption}
          </figcaption>
        )}
        {images.length > 1 && (
          <div className="mt-2 text-xs text-white/50">
            {index + 1} / {images.length}
          </div>
        )}
      </figure>
      {images.length > 1 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            go(1)
          }}
          className="absolute right-3 md:right-6 text-white/70 hover:text-white text-4xl leading-none px-2"
        >
          ›
        </button>
      )}
    </div>
  )
}

/* ─────────── album gallery (consecutive image messages) ─────────── */

const ALBUM_WINDOW_MS = 15000

function isAlbumNoiseStub(msg: InboxMessage) {
  if (msg.type !== "unsupported") return false
  const errs = Array.isArray(msg.payload?.errors) ? msg.payload.errors : []
  if (!errs.length) return false
  const blob = JSON.stringify(errs).toLowerCase()
  if (blob.includes("poll") || blob.includes("event")) return false
  const p = msg.payload || {}
  const hasMedia = !!(p.image || p.video || p.audio || p.document || p.sticker)
  return (
    (blob.includes("unsupported") || blob.includes("unknown") || blob.includes("131051")) &&
    !hasMedia
  )
}

export type RenderItem =
  | { kind: "album"; key: string; messages: InboxMessage[] }
  | { kind: "single"; key: string | number; msg: InboxMessage }

export function groupMessagesForRender(input: InboxMessage[]): RenderItem[] {
  let messages = input
  const hiddenIds = new Set<number>()
  for (let k = 0; k < messages.length; k++) {
    const m = messages[k]
    if (!isAlbumNoiseStub(m)) continue
    const adjacentToImage = [messages[k - 1], messages[k + 1]].some(
      (n) =>
        n &&
        n.type === "image" &&
        n.direction === m.direction &&
        Math.abs(+new Date(n.sent_at ?? 0) - +new Date(m.sent_at ?? 0)) <= ALBUM_WINDOW_MS
    )
    if (adjacentToImage) hiddenIds.add(m.id)
  }
  if (hiddenIds.size) messages = messages.filter((m) => !hiddenIds.has(m.id))

  const items: RenderItem[] = []
  let i = 0
  while (i < messages.length) {
    const msg = messages[i]
    if (msg.type === "image") {
      const group = [msg]
      let j = i + 1
      while (j < messages.length) {
        const next = messages[j]
        const prev = group[group.length - 1]
        if (
          next.type !== "image" ||
          next.direction !== msg.direction ||
          Math.abs(+new Date(next.sent_at ?? 0) - +new Date(prev.sent_at ?? 0)) > ALBUM_WINDOW_MS
        )
          break
        group.push(next)
        j++
      }
      if (group.length >= 2) {
        items.push({ kind: "album", key: `album-${group[0].id}`, messages: group })
        i = j
        continue
      }
    }
    items.push({ kind: "single", key: msg.id, msg })
    i++
  }
  return items
}

/** Attachment kinds Meta uses for Messenger / Instagram (`file` = document). */
const STORED_MEDIA_KIND: Record<string, string> = {
  image: "image",
  video: "video",
  audio: "audio",
  document: "file",
}

interface StoredMedia {
  type?: string
  url?: string
  original_url?: string
}

function storedMediaOf(msg: InboxMessage): StoredMedia[] {
  const list = msg.payload?.stored_media
  return Array.isArray(list) ? (list as StoredMedia[]).filter((m) => m && m.url) : []
}

/**
 * Resolve where a media message's bytes live (Show.jsx:714-718):
 *  1. `preview_url` / `link` — outbound uploads and already-cached inbound media;
 *  2. Messenger / Instagram attachments re-hosted at receive time
 *     (`payload.stored_media`, written by meta-inbound);
 *  3. a raw WhatsApp media id (`payload[type].id` / `payload.media_id`) — served
 *     through the lazy-download proxy, which caches the file on first hit.
 */
function mediaSrcOf(msg: InboxMessage, conversationUuid?: string): string | null {
  const p = msg.payload ?? {}
  const t = msg.type
  const direct = p.preview_url ?? p[t]?.preview_url ?? p[t]?.link ?? null
  if (direct) return direct

  const stored = storedMediaOf(msg)
  if (stored.length) {
    const wanted = STORED_MEDIA_KIND[t] ?? t
    return (stored.find((m) => m.type === wanted) ?? stored[0]).url ?? null
  }

  const rawMediaId = p[t]?.id ?? p.media_id ?? null
  if (rawMediaId && conversationUuid) {
    return `/api/app/inbox/${conversationUuid}/messages/${msg.id}/media`
  }
  return null
}

export function ImageGallery({
  messages,
  conversationUuid,
}: {
  messages: InboxMessage[]
  conversationUuid?: string
}) {
  const tz = useTimezone()
  const [lightbox, setLightbox] = useState<number | null>(null)
  const isOut = messages[0].direction === "out"
  const last = messages[messages.length - 1]
  const images = messages.map((m) => ({
    id: m.id,
    src: mediaSrcOf(m, conversationUuid) ?? "",
    caption: m.payload?.caption ?? (m.body && m.body !== "(media)" ? m.body : ""),
  }))
  const shown = images.slice(0, 4)
  const extra = images.length - shown.length

  const statusGlyph =
    last.status === "read" || last.status === "delivered"
      ? "✓✓"
      : last.status === "sent"
        ? "✓"
        : last.status === "failed"
          ? "✗"
          : "⋯"
  const statusClass = last.status === "read" ? "text-sky-200" : last.status === "failed" ? "text-red-200" : ""

  return (
    <div className={cn("flex mb-2", isOut ? "justify-end" : "justify-start")}>
      <div className={cn("max-w-[70%] rounded-2xl overflow-hidden", isOut ? OUT_BUBBLE : IN_BUBBLE)}>
        <div className={cn("grid gap-0.5 p-0.5", shown.length === 1 ? "grid-cols-1" : "grid-cols-2")}>
          {shown.map((img, idx) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setLightbox(idx)}
              className="relative block aspect-square overflow-hidden bg-black/10 group"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={img.src}
                alt="image"
                loading="lazy"
                className="h-full w-full object-cover transition group-hover:opacity-90"
              />
              {idx === 3 && extra > 0 && (
                <span className="absolute inset-0 bg-black/55 text-white flex items-center justify-center text-xl font-semibold">
                  +{extra}
                </span>
              )}
            </button>
          ))}
        </div>
        <div
          className={cn(
            "flex items-center justify-end gap-1 px-3 py-1 text-[10px]",
            isOut ? "text-emerald-100" : "text-muted-foreground"
          )}
        >
          {fmtTime(last.sent_at, tz)}
          {isOut && (
            <span title={last.status} className={statusClass}>
              {statusGlyph}
            </span>
          )}
        </div>
      </div>
      {lightbox !== null && (
        <ImageLightbox images={images} index={lightbox} onClose={() => setLightbox(null)} onIndex={setLightbox} />
      )}
    </div>
  )
}

/* ─────────────────────── special bubbles ─────────────────────── */

function LocationCard({ location, isOut }: { location: AnyJson; isOut: boolean }) {
  const { t } = useTranslation()
  const { latitude, longitude, name, address } = location ?? {}
  if (!latitude || !longitude)
    return <span className="text-xs opacity-85 italic">{t("inbox.location_unavailable")}</span>
  const mapUrl = `https://www.google.com/maps?q=${latitude},${longitude}`
  return (
    <a href={mapUrl} target="_blank" rel="noopener noreferrer" className="block rounded-xl overflow-hidden mb-1 border border-black/10">
      <div className="relative h-32 bg-muted flex items-center justify-center">
        <div className="text-center opacity-85">
          <svg className="h-8 w-8 mx-auto mb-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <span className="text-xs">{t("inbox.map")}</span>
        </div>
      </div>
      <div className={cn("px-3 py-2", isOut ? "bg-white/10" : "bg-muted/50")}>
        {name && <p className="text-xs font-semibold truncate">{name}</p>}
        {address && <p className="text-[10px] opacity-85 truncate">{address}</p>}
        <p className="text-[10px] opacity-85">
          {latitude}, {longitude}
        </p>
      </div>
    </a>
  )
}

function ContactCard({ contacts, isOut }: { contacts: AnyJson[]; isOut: boolean }) {
  const { t } = useTranslation()
  const c = contacts?.[0]
  if (!c) return <span className="text-xs opacity-85 italic">{t("inbox.contact_unavailable")}</span>
  const name = c.name?.formatted_name ?? c.name?.first_name ?? t("inbox.contact")
  const phone = c.phones?.[0]?.phone ?? c.phones?.[0]?.wa_id ?? ""
  return (
    <div className={cn("flex items-center gap-2.5 rounded-xl px-3 py-2.5 mb-1", isOut ? "bg-white/20" : "bg-muted")}>
      <div className={cn("h-9 w-9 rounded-full flex items-center justify-center text-sm font-bold shrink-0", isOut ? "bg-white/20" : "bg-muted")}>
        {name[0]?.toUpperCase() ?? "?"}
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold truncate">{name}</p>
        {phone && <p className="text-[10px] opacity-85">{phone}</p>}
        {contacts.length > 1 && (
          <p className="text-[10px] opacity-85">{t("inbox.plus_n_more", { count: contacts.length - 1 })}</p>
        )}
      </div>
    </div>
  )
}

function ReactionBubble({ reaction }: { reaction: AnyJson }) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-1 text-sm">
      <span className="text-xl">{reaction?.emoji}</span>
      <span className="text-[10px] opacity-85">{t("inbox.reacted")}</span>
    </div>
  )
}

function UnsupportedBubble({ payload, body }: { payload: AnyJson; body: string | null }) {
  const { t } = useTranslation()
  const errors = payload?.errors ?? []
  const errorTitle = errors[0]?.title ?? ""
  const isEvent = errorTitle.toLowerCase().includes("event") || body?.toLowerCase().includes("event")
  const isPoll = errorTitle.toLowerCase().includes("poll") || body?.toLowerCase().includes("poll")
  const Icon = isEvent ? Calendar : isPoll ? BarChart2 : AlertTriangle
  const label = isEvent
    ? t("inbox.event_unsupported")
    : isPoll
      ? t("inbox.poll_unsupported")
      : errorTitle || body || t("inbox.unsupported_message_type")
  return (
    <div className="flex items-center gap-2 opacity-85 italic text-xs py-0.5">
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{label}</span>
    </div>
  )
}

function EventBubble({ payload, body }: { payload: AnyJson; body: string | null }) {
  const { t } = useTranslation()
  const ev = payload?.event ?? {}
  const type = ev.type ?? ""
  const dir = ev.direction ?? ""
  const label = body || [type, dir].filter(Boolean).join(" — ") || t("inbox.call_event")
  const CallIcon = dir?.includes("MISSED") ? PhoneMissed : Phone
  return (
    <div className="flex items-center gap-2 opacity-85 italic text-xs py-0.5">
      <CallIcon className="h-3.5 w-3.5 shrink-0" />
      <span>{label}</span>
    </div>
  )
}

function PollTopLevelBubble({ payload, isOut }: { payload: AnyJson; isOut: boolean }) {
  const { t } = useTranslation()
  const poll = payload?.poll ?? {}
  const title = poll.title ?? t("inbox.poll")
  const options = poll.options ?? []
  return (
    <div className={cn("rounded-xl px-3 py-2.5 mb-1", isOut ? "bg-white/20" : "bg-muted")}>
      <div className="flex items-center gap-1.5 mb-2">
        <BarChart2 className="h-3.5 w-3.5 shrink-0" />
        <span className="text-xs font-semibold">{title}</span>
      </div>
      {options.map((opt: AnyJson, i: number) => (
        <div key={i} className="text-xs px-2 py-1 rounded mt-1 opacity-80 border border-current/10">
          {opt.name ?? opt.title ?? opt}
        </div>
      ))}
    </div>
  )
}

function InteractiveBubble({ payload, isOut }: { payload: AnyJson; isOut: boolean }) {
  const interactive = payload?.interactive ?? {}
  const body = interactive.body?.text ?? ""
  const buttons = interactive.action?.buttons ?? []
  const buttonReply = interactive.button_reply
  const listReply = interactive.list_reply
  if (buttonReply) return <WaText text={`✓ ${buttonReply.title}`} />
  if (listReply) return <WaText text={`☑ ${listReply.title}`} />
  return (
    <div>
      {body && <WaText text={body} className="mb-2 block" />}
      {buttons.map((b: AnyJson, i: number) => (
        <div
          key={i}
          className={cn(
            "mt-1 rounded-lg border px-3 py-1.5 text-xs text-center",
            isOut ? "border-white/30" : "border-border"
          )}
        >
          {b.reply?.title ?? b.title ?? b.text}
        </div>
      ))}
    </div>
  )
}

/* ─────────────────────── template renderer ─────────────────────── */

function resolveTemplateText(text: string | undefined, parameters: AnyJson[] = []) {
  if (!text) return text
  return text.replace(/\{\{(\d+)\}\}/g, (_, n) => {
    const param = parameters[parseInt(n, 10) - 1]
    if (!param) return `{{${n}}}`
    return param.text ?? param.payload ?? param.default ?? `{{${n}}}`
  })
}

function TemplateHeaderMedia({ components }: { components: AnyJson[] }) {
  const headerComp = components?.find((c) => (c.type ?? "").toUpperCase() === "HEADER")
  if (!headerComp) return null
  const param = headerComp.parameters?.[0]
  if (!param) return null
  const mediaType = param.type
  const mediaObj = param[mediaType] ?? {}
  const url = mediaObj.preview_url ?? mediaObj.link ?? null
  if (mediaType === "image") return <MediaImage src={url} />
  if (mediaType === "video") return <MediaVideo src={url} />
  if (mediaType === "document") return <MediaDocument src={url} filename={mediaObj.filename} />
  return null
}

function TemplateBodyContent({ components, isOut }: { components: AnyJson[]; isOut: boolean }) {
  if (!components?.length) return null
  const header = components.find((c) => (c.type ?? "").toUpperCase() === "HEADER")
  const body = components.find((c) => (c.type ?? "").toUpperCase() === "BODY")
  const footer = components.find((c) => (c.type ?? "").toUpperCase() === "FOOTER")
  const buttons = components.find((c) => (c.type ?? "").toUpperCase() === "BUTTONS")

  const headerText = header?.format === "TEXT" ? resolveTemplateText(header.text, header.parameters) : null
  const bodyText = body ? resolveTemplateText(body.text, body.parameters) : null
  const footerText = footer ? resolveTemplateText(footer.text, footer.parameters) : null
  const btns = buttons?.buttons ?? []

  return (
    <div>
      {headerText && (
        <p className="font-semibold mb-1">
          <WaText text={headerText} />
        </p>
      )}
      {bodyText && <WaText text={bodyText} />}
      {footerText && (
        <p className={cn("text-[11px] mt-1.5", isOut ? "text-emerald-100" : "text-muted-foreground")}>{footerText}</p>
      )}
      {btns.length > 0 && (
        <div
          className={cn(
            "mt-2 pt-2 border-t flex flex-col gap-1",
            isOut ? "border-white/20" : "border-border"
          )}
        >
          {btns.map((b: AnyJson, i: number) => (
            <div
              key={i}
              className={cn("text-xs text-center py-1 rounded", isOut ? "text-white/80" : "text-emerald-700 dark:text-emerald-400")}
            >
              {b.type === "URL" ? "🔗 " : b.type === "PHONE_NUMBER" ? "📞 " : "↩ "}
              {b.text}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* ─────────────────────── main bubble ─────────────────────── */

const MEDIA_TYPES = ["image", "video", "audio", "document"]
const KNOWN_TYPES = [
  "image",
  "video",
  "audio",
  "document",
  "location",
  "contacts",
  "interactive",
  "template",
  "poll",
  "event",
  "unsupported",
]

export function MessageBubble({
  msg,
  conversationUuid,
}: {
  msg: InboxMessage
  /** Needed to build the inbound-media proxy URL. */
  conversationUuid?: string
}) {
  const { t } = useTranslation()
  const tz = useTimezone()
  const isOut = msg.direction === "out"
  const p = msg.payload ?? {}
  const mediaType = msg.type ?? "text"
  const mediaSrc = mediaSrcOf(msg, conversationUuid)
  // Messenger / Instagram can carry several attachments in one message; the
  // first is rendered by the typed block below, the rest follow it.
  const extraMedia = storedMediaOf(msg).filter((m) => m.url !== mediaSrc)

  const templateComponents =
    p.template?.definition ?? p.template?.components ?? (Array.isArray(p.components) ? p.components : null)

  const reaction = p.reaction
  const sticker = mediaType === "sticker"
  // "(media)" and "[image]"-style bodies are placeholders, not captions.
  const isPlaceholderBody = !msg.body || msg.body === "(media)" || /^\[\w+\]$/.test(msg.body)
  const caption = p.caption ?? p[mediaType]?.caption ?? (isPlaceholderBody ? "" : msg.body)

  // Reaction: no bubble
  if (mediaType === "reaction" || reaction) {
    return (
      <div className={cn("flex mb-1", isOut ? "justify-end" : "justify-start")}>
        <ReactionBubble reaction={reaction ?? p} />
      </div>
    )
  }

  // Sticker: transparent
  if (sticker) {
    return (
      <div className={cn("flex mb-2", isOut ? "justify-end" : "justify-start")}>
        {mediaSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mediaSrc} alt="sticker" className="h-24 w-24 object-contain" />
        ) : (
          <span className="text-xs opacity-85 italic">{t("inbox.sticker")}</span>
        )}
      </div>
    )
  }

  const statusGlyph =
    msg.status === "read"
      ? "✓✓"
      : msg.status === "delivered"
        ? "✓✓"
        : msg.status === "sent"
          ? "✓"
          : msg.status === "failed"
            ? "✗"
            : "⋯"
  const statusClass = msg.status === "read" ? "text-sky-200" : msg.status === "failed" ? "text-red-200" : ""

  const timeRow = (
    <div
      className={cn(
        "flex items-center gap-1 text-[10px] mt-1",
        isOut ? "text-emerald-100 justify-end" : "text-muted-foreground"
      )}
    >
      {fmtTime(msg.sent_at, tz)}
      {isOut && (
        <span title={msg.status} className={statusClass}>
          {statusGlyph}
        </span>
      )}
    </div>
  )

  return (
    <div className={cn("flex mb-2", isOut ? "justify-end" : "justify-start")}>
      <div className={cn("max-w-[70%] rounded-2xl overflow-hidden text-sm", isOut ? OUT_BUBBLE : IN_BUBBLE)}>
        {templateComponents && <TemplateHeaderMedia components={templateComponents} />}

        <div className="px-3 py-2.5">
          {mediaType === "image" && <MediaImage src={mediaSrc} alt={caption} />}
          {mediaType === "video" && <MediaVideo src={mediaSrc} />}
          {mediaType === "audio" && <MediaAudio src={mediaSrc} />}
          {mediaType === "document" && (
            <MediaDocument
              src={mediaSrc}
              filename={p.filename ?? p.document?.filename ?? p[mediaType]?.filename}
              isOut={isOut}
            />
          )}
          {mediaType === "location" && <LocationCard location={p.location ?? p} isOut={isOut} />}
          {mediaType === "contacts" && <ContactCard contacts={p.contacts ?? [p]} isOut={isOut} />}
          {mediaType === "interactive" && <InteractiveBubble payload={p} isOut={isOut} />}
          {templateComponents && <TemplateBodyContent components={templateComponents} isOut={isOut} />}
          {mediaType === "template" && !templateComponents && <WaText text={msg.body || "[template]"} />}
          {mediaType === "poll" && <PollTopLevelBubble payload={p} isOut={isOut} />}
          {mediaType === "event" && <EventBubble payload={p} body={msg.body} />}
          {mediaType === "unsupported" && <UnsupportedBubble payload={p} body={msg.body} />}

          {!templateComponents && (mediaType === "text" || !KNOWN_TYPES.includes(mediaType)) && (
            <WaText text={msg.body || t("inbox.media_placeholder")} />
          )}

          {extraMedia.map((m, i) =>
            m.type === "image" ? (
              <MediaImage key={i} src={m.url ?? null} />
            ) : m.type === "video" ? (
              <MediaVideo key={i} src={m.url ?? null} />
            ) : m.type === "audio" ? (
              <MediaAudio key={i} src={m.url ?? null} />
            ) : (
              <MediaDocument key={i} src={m.url ?? null} isOut={isOut} />
            )
          )}

          {MEDIA_TYPES.includes(mediaType) && caption && (
            <p className="text-xs mt-1 opacity-90">
              <WaText text={caption} />
            </p>
          )}

          {timeRow}
        </div>
      </div>
    </div>
  )
}

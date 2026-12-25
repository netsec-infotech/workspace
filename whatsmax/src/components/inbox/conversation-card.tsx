"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTranslation } from "react-i18next"
import { format, isToday, isYesterday } from "date-fns"
import { cn } from "@/lib/utils"
import { ChannelBrandIcon } from "./channel-icon"

export interface ConversationListItem {
  id: number
  uuid: string
  status: string
  unread_count: number
  last_message_at: string | null
  contact: {
    uuid?: string
    first_name: string | null
    last_name: string | null
    phone_e164: string | null
  } | null
  channel: string
  last_message: { body: string | null } | null
  labels: { id: number; name: string; color: string }[]
}

export function conversationName(c: ConversationListItem, unknownLabel = "Unknown") {
  const full = [c.contact?.first_name, c.contact?.last_name].filter(Boolean).join(" ").trim()
  return full || c.contact?.phone_e164 || unknownLabel
}

function shortTime(iso: string | null, yesterdayLabel: string) {
  if (!iso) return ""
  try {
    const d = new Date(iso)
    if (isToday(d)) return format(d, "HH:mm")
    if (isYesterday(d)) return yesterdayLabel
    return format(d, "MMM d")
  } catch {
    return ""
  }
}

export function ConversationCard({
  conv,
  isActive,
  isFlashing,
  query,
}: {
  conv: ConversationListItem
  isActive?: boolean
  isFlashing?: boolean
  /** Current list filters — carried into the thread URL so they survive. */
  query?: string
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const name = conversationName(conv, t("inbox.unknown_contact"))
  const unread = conv.unread_count > 0

  const handleContactClick = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (conv.contact?.uuid) router.push(`/app/contacts/${conv.contact.uuid}`)
  }

  return (
    <Link
      href={`/app/inbox/${conv.uuid}${query ? `?${query}` : ""}`}
      className={cn(
        "block px-3 py-3 border-b border-border transition-colors",
        isActive
          ? "bg-emerald-50 dark:bg-emerald-900/20 border-l-2 border-l-emerald-600"
          : isFlashing
            ? "animate-pulse bg-emerald-50/60 dark:bg-emerald-900/10"
            : "hover:bg-muted/50"
      )}
    >
      <div className="flex items-start gap-2.5">
        {/* Avatar with channel badge */}
        <button onClick={handleContactClick} title={t("inbox.view_contact")} className="relative shrink-0 group">
          <div className="h-9 w-9 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center text-sm font-semibold text-emerald-700 dark:text-emerald-300 group-hover:ring-2 group-hover:ring-emerald-400 transition">
            {name[0]?.toUpperCase() ?? "?"}
          </div>
          <span className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-card flex items-center justify-center">
            <ChannelBrandIcon channel={conv.channel} className="h-3 w-3" />
          </span>
        </button>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <button
              onClick={handleContactClick}
              title={t("inbox.view_contact_profile")}
              className={cn(
                "text-sm truncate text-left hover:underline",
                unread
                  ? "font-semibold text-foreground"
                  : "font-medium text-foreground"
              )}
            >
              {name}
            </button>
            <span className="text-[11px] text-muted-foreground shrink-0">{shortTime(conv.last_message_at, t("inbox.yesterday"))}</span>
          </div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <p
              className={cn(
                "text-xs truncate flex-1",
                unread ? "text-foreground" : "text-muted-foreground"
              )}
            >
              {conv.last_message?.body || t("inbox.media_placeholder")}
            </p>
            {unread && (
              <span className="shrink-0 h-5 min-w-5 rounded-full bg-emerald-700 text-white text-[10px] font-bold flex items-center justify-center px-1">
                {conv.unread_count > 99 ? "99+" : conv.unread_count}
              </span>
            )}
          </div>
          {conv.labels?.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1.5">
              {conv.labels.map((label) => (
                <span
                  key={label.id}
                  className="inline-flex items-center rounded-full px-1.5 py-px text-[10px] font-medium text-white"
                  style={{ backgroundColor: label.color }}
                >
                  {label.name}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </Link>
  )
}

"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { format, isToday, isYesterday } from "date-fns"
import { formatDateTimeTz } from "@/lib/format-tz"
import { useTimezone } from "@/components/layouts/timezone-provider"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import type { TFunction } from "i18next"
import {
  ArrowRightLeft,
  Bot,
  CheckCircle,
  ChevronDown,
  Eye,
  History,
  Loader2,
  MessageSquare,
  PlusCircle,
  Send,
  ShoppingBag,
  StickyNote,
  Tag,
  UserCheck,
  UserMinus,
  type LucideIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { usePresenceChannel, usePusherChannel, useRealtimeEnabled } from "@/hooks/use-pusher"
import { CHANNELS } from "@/lib/pusher.client"
import { channelCap } from "@/modules/inbox/services/channel-registry"
import { ChannelBrandIcon, CHANNEL_LABELS } from "./channel-icon"
import { EmptyState } from "@/components/empty-state"
import {
  MessageBubble,
  ImageGallery,
  groupMessagesForRender,
  type InboxMessage,
} from "./message-bubble"
import { Composer } from "./composer"
import { ConversationRightPanel, type RightPanelContact } from "./conversation-right-panel"
import type { SidebarLabel } from "./filter-sidebar"

interface Member {
  id: number
  name: string
  email?: string | null
}
interface Note {
  id: number
  body: string
  created_at: string
  user: { id: number; name: string } | null
}
interface ThreadConversation {
  id: number
  uuid: string
  status: string
  assigned_user_id: number | null
  assigned_to: string
  is_whatsapp_window_open: boolean
  contact: RightPanelContact | null
  channel: string
  channel_account_name: string | null
}

interface Activity {
  id: number
  type: string
  meta: Record<string, string | number | null> | null
  created_at: string
  user: { id: number; name: string } | null
}
interface ContactOrder {
  number: string | null
  status: string | null
  financial_status: string | null
  fulfillment_status: string | null
  currency: string | null
  total: string
  tracking_url: string | null
  placed_at: string | null
}
interface TypingUser {
  user_id: number
  user_name: string
}

type TabKey = "messages" | "notes" | "orders" | "activity"

/** Poll interval for the open thread when realtime is off. */
const THREAD_POLL_MS = 5000

const STATUS_COLORS: Record<string, string> = {
  open: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300",
  pending: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  resolved: "bg-muted text-foreground",
  snoozed: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300",
}
/** i18n keys — Show.jsx `inbox.status_${s}`. */
const STATUS_LABEL_KEYS: Record<string, string> = {
  open: "inbox.status_open",
  pending: "inbox.status_pending",
  resolved: "inbox.status_resolved",
  snoozed: "inbox.status_snoozed",
}

/* ── activity trail (Show.jsx ACTIVITY_STYLES / activityText / ActivityRow) ── */
const ACTIVITY_STYLES: Record<string, { Icon: LucideIcon; color: string }> = {
  created: {
    Icon: PlusCircle,
    color: "bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-300",
  },
  assigned: {
    Icon: UserCheck,
    color: "bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-300",
  },
  transferred: {
    Icon: ArrowRightLeft,
    color: "bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-300",
  },
  unassigned: { Icon: UserMinus, color: "bg-muted text-muted-foreground" },
  status_changed: {
    Icon: CheckCircle,
    color: "bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-300",
  },
  handover: {
    Icon: Bot,
    color: "bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-300",
  },
  label_added: {
    Icon: Tag,
    color: "bg-teal-100 text-teal-600 dark:bg-teal-900/30 dark:text-teal-300",
  },
  label_removed: {
    Icon: Tag,
    color: "bg-rose-100 text-rose-600 dark:bg-rose-900/30 dark:text-rose-300",
  },
}

function activityText(a: Activity, t: TFunction): string {
  const actor = a.user?.name || t("inbox.activity_system")
  const m = a.meta ?? {}
  const status = (v: unknown) =>
    typeof v === "string" && v ? (STATUS_LABEL_KEYS[v] ? t(STATUS_LABEL_KEYS[v]) : v) : "—"
  switch (a.type) {
    case "created":
      return a.user ? t("inbox.activity_created", { actor }) : t("inbox.activity_conversation_started")
    case "assigned":
      return t("inbox.activity_assigned", { actor, agent: m.to_name || "—" })
    case "transferred":
      return t("inbox.activity_transferred", { actor, from: m.from_name || "—", to: m.to_name || "—" })
    case "unassigned":
      return t("inbox.activity_unassigned", { actor, agent: m.from_name || "—" })
    case "status_changed":
      return t("inbox.activity_status_changed", { actor, from: status(m.from), to: status(m.to) })
    case "handover":
      return m.to === "human"
        ? t("inbox.activity_handover_human", { actor })
        : t("inbox.activity_handover_bot", { actor })
    case "label_added":
      return t("inbox.activity_label_added", { actor, label: m.label || "—" })
    case "label_removed":
      return t("inbox.activity_label_removed", { actor, label: m.label || "—" })
    default:
      return a.type
  }
}

function ActivityRow({ activity, isLast }: { activity: Activity; isLast: boolean }) {
  const { t } = useTranslation()
  const tz = useTimezone()
  const { Icon, color } = ACTIVITY_STYLES[activity.type] ?? {
    Icon: History,
    color: "bg-muted text-muted-foreground",
  }
  return (
    <div className="flex gap-3">
      <div className="flex flex-col items-center">
        <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full", color)}>
          <Icon className="h-3.5 w-3.5" />
        </span>
        {!isLast && <span className="bg-border my-1 w-px flex-1" />}
      </div>
      <div className={cn("min-w-0", !isLast && "pb-4")}>
        <p className="text-foreground text-sm">{activityText(activity, t)}</p>
        <p className="text-muted-foreground mt-0.5 text-xs">
          {activity.created_at ? formatDateTimeTz(activity.created_at, tz) : ""}
        </p>
      </div>
    </div>
  )
}

function dateSeparator(iso: string | null, t: TFunction) {
  if (!iso) return ""
  try {
    const d = new Date(iso)
    if (isToday(d)) return t("inbox.today")
    if (isYesterday(d)) return t("inbox.yesterday")
    return format(d, "MMMM d, yyyy")
  } catch {
    return ""
  }
}
function dayKey(iso: string | null) {
  if (!iso) return ""
  try {
    return format(new Date(iso), "yyyy-MM-dd")
  } catch {
    return ""
  }
}

/** Message row as the JSON API returns it. */
interface RawMessage {
  id: number
  direction: string
  type: string
  body: string | null
  status: string
  sent_at: string | null
  created_at: string
  payload?: unknown
}

function toInboxMessage(m: RawMessage): InboxMessage {
  return {
    id: m.id,
    direction: m.direction,
    type: m.type,
    body: m.body,
    status: m.status,
    sent_at: m.sent_at ?? m.created_at,
    payload: m.payload ?? undefined,
  }
}

function contactDisplay(c: RightPanelContact | null, unknownLabel: string) {
  const full = [c?.first_name, c?.last_name].filter(Boolean).join(" ").trim()
  return full || c?.phone_e164 || unknownLabel
}

/* ── agent assign dropdown ── */
function AgentDropdown({
  members,
  currentUserId,
  onAssign,
  onClose,
}: {
  members: Member[]
  currentUserId: number | null
  onAssign: (id: number | null) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState("")
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener("mousedown", handler)
    return () => document.removeEventListener("mousedown", handler)
  }, [onClose])

  const filtered = members.filter(
    (m) =>
      m.name.toLowerCase().includes(query.toLowerCase()) ||
      (m.email ?? "").toLowerCase().includes(query.toLowerCase())
  )

  return (
    <div
      ref={ref}
      className="absolute top-full mt-1 right-0 z-50 w-56 bg-card border border-border rounded-xl shadow-lg overflow-hidden"
    >
      <div className="p-2 border-b border-border">
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("inbox.search_agents")}
          className="w-full text-xs bg-muted rounded-lg px-2.5 py-1.5 focus:outline-none placeholder:text-muted-foreground"
        />
      </div>
      <div className="max-h-52 overflow-y-auto">
        <button
          type="button"
          onClick={() => {
            onAssign(null)
            onClose()
          }}
          className="w-full text-left px-3 py-2 text-xs text-muted-foreground hover:bg-muted/50 transition border-b border-border"
        >
          {t("inbox.unassign")}
        </button>
        {filtered.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              onAssign(m.id)
              onClose()
            }}
            className="w-full text-left px-3 py-2 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition"
          >
            <div className="flex items-center gap-2">
              <div className="h-6 w-6 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center text-xs font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                {m.name[0]?.toUpperCase()}
              </div>
              <div className="min-w-0">
                <p
                  className={cn(
                    "text-xs font-medium truncate",
                    m.id === currentUserId
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-foreground"
                  )}
                >
                  {m.name} {m.id === currentUserId && t("inbox.you_paren")}
                </p>
                {m.email && <p className="text-[10px] text-muted-foreground truncate">{m.email}</p>}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}

export function InboxThread({
  conversation,
  initialMessages,
  initialHasMore = false,
  hasEcommerceStore = false,
  teamMembers,
  allLabels,
  activeLabels,
  currentUserId,
}: {
  conversation: ThreadConversation
  initialMessages: InboxMessage[]
  /** Older messages exist above the first loaded page. */
  initialHasMore?: boolean
  /** A store is connected → Orders tab + share-product button. */
  hasEcommerceStore?: boolean
  teamMembers: Member[]
  allLabels: SidebarLabel[]
  activeLabels: SidebarLabel[]
  currentUserId: number | null
}) {
  const { t } = useTranslation()
  const { uuid } = conversation
  const router = useRouter()
  const tz = useTimezone()
  const channel = conversation.channel
  const hasSessionWindow = channelCap(channel)?.requiresSessionWindow ?? false
  const isWindowOpen = conversation.is_whatsapp_window_open ?? !hasSessionWindow

  const [messages, setMessages] = useState<InboxMessage[]>(initialMessages)
  const [status, setStatus] = useState(conversation.status)
  const [assignedUserId, setAssignedUserId] = useState<number | null>(conversation.assigned_user_id)
  const [assignedTo, setAssignedTo] = useState(conversation.assigned_to ?? "bot")
  const [labels, setLabels] = useState<SidebarLabel[]>(activeLabels)
  const [activeTab, setActiveTab] = useState<TabKey>("messages")
  const [notes, setNotes] = useState<Note[]>([])
  const [noteBody, setNoteBody] = useState("")
  const [notePosting, setNotePosting] = useState(false)
  const [orders, setOrders] = useState<ContactOrder[]>([])
  const [ordersLoaded, setOrdersLoaded] = useState(false)
  const [activities, setActivities] = useState<Activity[]>([])
  const [activitiesLoaded, setActivitiesLoaded] = useState(false)
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([])
  const [showAgentDrop, setShowAgentDrop] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(initialHasMore)
  const [loadingMore, setLoadingMore] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const topSentinelRef = useRef<HTMLDivElement>(null)
  /** scrollHeight captured before older messages are prepended. */
  const prependAnchor = useRef<number | null>(null)
  const lastMessageId = useRef<number | null>(null)

  const realtimeOn = useRealtimeEnabled()
  const contactName = contactDisplay(conversation.contact, t("inbox.unknown_contact"))
  const contactUuid = conversation.contact?.uuid ?? null
  const assignedAgent = teamMembers.find((m) => m.id === assignedUserId)

  // Presence: who else has this conversation open (Show.jsx "X is viewing").
  const viewers = usePresenceChannel(CHANNELS.presence(uuid))
  const otherViewers = viewers.filter((v) => v.id !== currentUserId)

  // Keep the viewport stable when older messages are prepended; jump to the
  // bottom only when a NEW message lands at the end (or on first paint).
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (el && prependAnchor.current !== null) {
      el.scrollTop += el.scrollHeight - prependAnchor.current
      prependAnchor.current = null
    }
    const newest = messages.length ? messages[messages.length - 1].id : null
    if (newest !== lastMessageId.current) {
      const first = lastMessageId.current === null
      lastMessageId.current = newest
      bottomRef.current?.scrollIntoView({ behavior: first ? "auto" : "smooth" })
    }
  }, [messages])

  // Returning to the Messages tab remounts the scroller — land on the newest.
  useLayoutEffect(() => {
    if (activeTab === "messages") bottomRef.current?.scrollIntoView({ behavior: "auto" })
  }, [activeTab])

  useEffect(() => {
    if (activeTab !== "notes") return
    fetch(`/api/app/inbox/${uuid}/notes`)
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setNotes(Array.isArray(d) ? d : []))
      .catch(() => {})
  }, [activeTab, uuid])

  useEffect(() => {
    if (activeTab !== "orders" || !contactUuid) return
    fetch(`/api/app/contacts/${contactUuid}/orders`)
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setOrders(Array.isArray(d) ? d : []))
      .catch(() => {})
      .finally(() => setOrdersLoaded(true))
  }, [activeTab, contactUuid])

  useEffect(() => {
    if (activeTab !== "activity") return
    fetch(`/api/app/inbox/${uuid}/activities`)
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setActivities(Array.isArray(d) ? d : []))
      .catch(() => {})
      .finally(() => setActivitiesLoaded(true))
  }, [activeTab, uuid])

  const upsert = useCallback(
    (m: InboxMessage) =>
      setMessages((prev) => {
        const i = prev.findIndex((x) => x.id === m.id)
        if (i === -1) return [...prev, m].sort((a, b) => a.id - b.id)
        const copy = [...prev]
        // A thin realtime event must not wipe a payload we already hold.
        copy[i] = { ...copy[i], ...m, payload: m.payload ?? copy[i].payload }
        return copy
      }),
    []
  )

  /** Load the previous (older) page and prepend it. */
  const loadOlder = useCallback(async () => {
    if (loadingMore || !hasMore || messages.length === 0) return
    setLoadingMore(true)
    try {
      const res = await fetch(`/api/app/inbox/${uuid}/messages?before=${messages[0].id}`)
      if (!res.ok) return
      const page = (await res.json()) as { data: RawMessage[]; has_more: boolean }
      const older = page.data.map(toInboxMessage)
      prependAnchor.current = scrollRef.current?.scrollHeight ?? null
      setMessages((prev) => {
        const known = new Set(prev.map((m) => m.id))
        return [...older.filter((m) => !known.has(m.id)), ...prev]
      })
      setHasMore(page.has_more)
    } finally {
      setLoadingMore(false)
    }
  }, [hasMore, loadingMore, messages, uuid])

  // Infinite scroll upwards: fetch when the top sentinel scrolls into view.
  useEffect(() => {
    const root = scrollRef.current
    const target = topSentinelRef.current
    if (!root || !target || !hasMore || activeTab !== "messages") return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void loadOlder()
      },
      { root, rootMargin: "120px 0px 0px 0px" }
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [hasMore, loadOlder, activeTab])

  // Polling fallback: with realtime off nothing pushes new messages or delivery
  // ticks into the open thread, so re-read the newest page on a timer.
  useEffect(() => {
    if (realtimeOn) return
    let cancelled = false
    const tick = async () => {
      if (document.visibilityState !== "visible") return
      try {
        const res = await fetch(`/api/app/inbox/${uuid}/messages?limit=30`)
        if (!res.ok || cancelled) return
        const page = (await res.json()) as { data: RawMessage[] }
        for (const m of page.data) upsert(toInboxMessage(m))
      } catch {
        /* transient — next tick retries */
      }
    }
    const timer = setInterval(tick, THREAD_POLL_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [realtimeOn, uuid, upsert])

  const typingTimers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map())
  useEffect(() => {
    const timers = typingTimers.current
    return () => {
      for (const t of timers.values()) clearTimeout(t)
    }
  }, [])

  usePusherChannel(CHANNELS.conversation(uuid), {
    "message.received": (d) => upsert(d as InboxMessage),
    "message.sent": (d) => upsert(d as InboxMessage),
    "message.status": (d) => {
      const data = d as { id: number; status: string }
      setMessages((prev) => prev.map((m) => (m.id === data.id ? { ...m, status: data.status } : m)))
    },
    "conversation.updated": () => router.refresh(),
    // Typing is a LIST of agents (Show.jsx:1559-1566). The mobile API nests the
    // user, the web route sends it flat — accept both shapes.
    typing: (d) => {
      const data = d as {
        user_id?: number
        user_name?: string
        user?: { id: number; name: string }
        is_typing: boolean
      }
      const userId = data.user_id ?? data.user?.id
      const userName = data.user_name ?? data.user?.name ?? t("inbox.someone")
      if (!userId || userId === currentUserId) return
      const clear = () => {
        setTypingUsers((prev) => prev.filter((u) => u.user_id !== userId))
        const t = typingTimers.current.get(userId)
        if (t) clearTimeout(t)
        typingTimers.current.delete(userId)
      }
      if (!data.is_typing) return clear()
      setTypingUsers((prev) =>
        prev.some((u) => u.user_id === userId)
          ? prev
          : [...prev, { user_id: userId, user_name: userName }]
      )
      const existing = typingTimers.current.get(userId)
      if (existing) clearTimeout(existing)
      typingTimers.current.set(userId, setTimeout(clear, 3000))
    },
  })

  async function changeStatus(value: string) {
    setStatus(value)
    await fetch(`/api/app/inbox/${uuid}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: value }),
    }).catch(() => {})
  }

  async function changeAssignee(id: number | null) {
    // Assignment and bot/human mode are independent (InboxController@assign).
    setAssignedUserId(id)
    await fetch(`/api/app/inbox/${uuid}/assign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: id }),
    }).catch(() => {})
  }

  async function handover(mode: "human" | "bot") {
    setAssignedTo(mode)
    await fetch(`/api/app/inbox/${uuid}/handover`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode }),
    }).catch(() => {})
  }

  async function toggleLabel(label: SidebarLabel) {
    const attached = labels.some((l) => l.id === label.id)
    if (attached) {
      setLabels((l) => l.filter((x) => x.id !== label.id))
      await fetch(`/api/app/inbox/${uuid}/labels/${label.id}`, { method: "DELETE" }).catch(() => {})
    } else {
      setLabels((l) => [...l, label])
      await fetch(`/api/app/inbox/${uuid}/labels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label_id: label.id }),
      }).catch(() => {})
    }
  }

  async function postNote(e: React.FormEvent) {
    e.preventDefault()
    if (!noteBody.trim() || notePosting) return
    setNotePosting(true)
    try {
      const res = await fetch(`/api/app/inbox/${uuid}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: noteBody }),
      })
      if (res.ok) {
        const note = await res.json()
        setNotes((n) => [note, ...n])
        setNoteBody("")
      }
    } finally {
      setNotePosting(false)
    }
  }

  function onSent(msg: InboxMessage | undefined) {
    if (msg) upsert(msg)
  }
  useEffect(() => {
    if (sendError) toast.error(sendError)
  }, [sendError])

  // Build render items, annotating each with whether it starts a new day.
  const renderItems = groupMessagesForRender(messages).map((item, i, arr) => {
    const msgForDay = item.kind === "album" ? item.messages[0] : item.msg
    const dk = dayKey(msgForDay.sent_at)
    const prev = arr[i - 1]
    const prevMsg = prev ? (prev.kind === "album" ? prev.messages[0] : prev.msg) : null
    const showSep = !prevMsg || dayKey(prevMsg.sent_at) !== dk
    return { item, msgForDay, showSep }
  })

  return (
    <div className="flex h-full w-full min-w-0">
      {/* ── Main thread ── */}
      <div className="flex-1 flex flex-col min-w-0 bg-muted/50">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-2.5 border-b border-border bg-card shrink-0">
          <div className="relative shrink-0">
            <div className="h-9 w-9 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              {contactName[0]?.toUpperCase() ?? "?"}
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-card flex items-center justify-center">
              <ChannelBrandIcon channel={channel} className="h-3 w-3" />
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm text-foreground truncate">{contactName}</p>
            <p className="text-xs text-muted-foreground flex items-center gap-1.5">
              <ChannelBrandIcon channel={channel} className="h-3 w-3 shrink-0" />
              <span>{CHANNEL_LABELS[channel] ?? channel}</span>
              {conversation.channel_account_name && (
                <>
                  <span className="text-muted-foreground/60">·</span>
                  <span>{conversation.channel_account_name}</span>
                </>
              )}
            </p>
          </div>

          {/* Presence */}
          {otherViewers.length > 0 && (
            <div className="items-center gap-1 text-xs text-muted-foreground hidden xl:flex">
              <Eye className="h-3.5 w-3.5" />
              <span>{t("inbox.viewing", { names: otherViewers.map((v) => v.name).join(", ") })}</span>
            </div>
          )}

          {/* Agent assign */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowAgentDrop((v) => !v)}
              className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted/50 transition"
            >
              <UserCheck className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate max-w-[80px]">{assignedAgent?.name ?? t("inbox.assign")}</span>
              <ChevronDown className="h-3 w-3 shrink-0" />
            </button>
            {showAgentDrop && (
              <AgentDropdown
                members={teamMembers}
                currentUserId={currentUserId}
                onAssign={changeAssignee}
                onClose={() => setShowAgentDrop(false)}
              />
            )}
          </div>

          {/* Status */}
          <select
            value={status}
            onChange={(e) => changeStatus(e.target.value)}
            className={cn(
              "rounded-full border-0 px-3 py-1 text-xs font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-500",
              STATUS_COLORS[status] ?? "bg-muted text-foreground"
            )}
          >
            {["open", "pending", "resolved", "snoozed"].map((s) => (
              <option key={s} value={s} className="bg-card text-foreground">
                {t(STATUS_LABEL_KEYS[s])}
              </option>
            ))}
          </select>
        </div>

        {/* Tab bar */}
        <div className="flex border-b border-border bg-card shrink-0">
          {(
            [
              { key: "messages", label: t("inbox.tab_messages"), icon: null },
              { key: "notes", label: t("inbox.tab_notes"), icon: <StickyNote className="inline h-3.5 w-3.5 mr-1 -mt-0.5" /> },
              ...(hasEcommerceStore
                ? [
                    {
                      key: "orders",
                      label: t("inbox.tab_orders"),
                      icon: <ShoppingBag className="inline h-3.5 w-3.5 mr-1 -mt-0.5" />,
                    },
                  ]
                : []),
              { key: "activity", label: t("inbox.tab_activity"), icon: <History className="inline h-3.5 w-3.5 mr-1 -mt-0.5" /> },
            ] as { key: TabKey; label: string; icon: React.ReactNode }[]
          ).map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                "px-5 py-2.5 text-sm font-medium border-b-2 transition",
                activeTab === tab.key
                  ? "border-emerald-600 text-emerald-700 dark:text-emerald-300"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        {/* Messages tab */}
        {activeTab === "messages" && (
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-1">
            <div ref={topSentinelRef} />
            {hasMore && (
              <div className="flex justify-center pb-2">
                <button
                  type="button"
                  onClick={() => void loadOlder()}
                  disabled={loadingMore}
                  className="text-muted-foreground hover:text-foreground bg-card border-border flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition disabled:opacity-60"
                >
                  {loadingMore && <Loader2 className="h-3 w-3 animate-spin" />}
                  {loadingMore ? t("common.loading") : t("inbox.load_older_messages")}
                </button>
              </div>
            )}
            {renderItems.map(({ item, msgForDay, showSep }) => (
              <div key={item.key}>
                {showSep && (
                  <div className="flex justify-center my-3">
                    <span className="text-[11px] font-medium text-muted-foreground bg-card px-3 py-1 rounded-full border border-border">
                      {dateSeparator(msgForDay.sent_at, t)}
                    </span>
                  </div>
                )}
                {item.kind === "album" ? (
                  <ImageGallery messages={item.messages} conversationUuid={uuid} />
                ) : (
                  <MessageBubble msg={item.msg} conversationUuid={uuid} />
                )}
              </div>
            ))}
            {messages.length === 0 && (
              <div className="py-8">
                <EmptyState
                  icon={MessageSquare}
                  title={t("inbox.no_messages_yet")}
                  description={t("inbox.no_messages_desc")}
                />
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}

        {/* Notes tab */}
        {activeTab === "notes" && (
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            <form onSubmit={postNote} className="flex gap-2 mb-3">
              <textarea
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                placeholder={t("inbox.note_placeholder")}
                rows={2}
                className="flex-1 rounded-xl border border-input bg-card px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="submit"
                disabled={notePosting || !noteBody.trim()}
                className="self-end rounded-xl bg-amber-500 p-2.5 text-amber-950 hover:bg-amber-400 disabled:opacity-50 transition"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
            {notes.length === 0 ? (
              <div className="py-6">
                <EmptyState
                  icon={StickyNote}
                  title={t("inbox.no_internal_notes")}
                  description={t("inbox.no_internal_notes_desc")}
                />
              </div>
            ) : (
              notes.map((note) => (
                <div
                  key={note.id}
                  className="rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 p-3 text-sm"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-semibold text-amber-800 dark:text-amber-300">{note.user?.name ?? t("inbox.you")}</span>
                    <span className="text-xs text-muted-foreground">
                      {note.created_at ? formatDateTimeTz(note.created_at, tz) : ""}
                    </span>
                  </div>
                  <p className="text-foreground whitespace-pre-wrap">{note.body}</p>
                </div>
              ))
            )}
          </div>
        )}

        {/* Orders tab */}
        {activeTab === "orders" && (
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {!ordersLoaded ? (
              <p className="text-muted-foreground py-6 text-center text-sm">{t("inbox.loading_orders")}</p>
            ) : orders.length === 0 ? (
              <div className="py-6">
                <EmptyState
                  icon={ShoppingBag}
                  title={t("inbox.no_orders")}
                  description={t("inbox.no_orders_desc")}
                />
              </div>
            ) : (
              orders.map((o, i) => (
                <div key={o.number ?? i} className="bg-card border-border rounded-xl border p-3 text-sm">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-foreground font-semibold">{o.number || "—"}</span>
                    <span className="text-foreground font-semibold">
                      {o.currency} {o.total}
                    </span>
                  </div>
                  <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
                    {o.fulfillment_status && (
                      <span className="bg-muted rounded-full px-2 py-0.5">{o.fulfillment_status}</span>
                    )}
                    {o.financial_status && (
                      <span className="bg-muted rounded-full px-2 py-0.5">{o.financial_status}</span>
                    )}
                    {o.placed_at && <span>{formatDateTimeTz(o.placed_at, tz)}</span>}
                  </div>
                  {o.tracking_url && (
                    <a
                      href={o.tracking_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 inline-block text-xs text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                      {t("inbox.track_shipment")}
                    </a>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* Activity tab */}
        {activeTab === "activity" && (
          <div className="flex-1 overflow-y-auto p-4">
            {!activitiesLoaded ? (
              <p className="text-muted-foreground py-6 text-center text-sm">{t("inbox.loading_activity")}</p>
            ) : activities.length === 0 ? (
              <div className="py-6">
                <EmptyState
                  icon={History}
                  title={t("inbox.no_activity")}
                  description={t("inbox.no_activity_desc")}
                />
              </div>
            ) : (
              <div>
                {activities.map((a, i) => (
                  <ActivityRow key={a.id} activity={a} isLast={i === activities.length - 1} />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Typing indicator (messages tab) */}
        {typingUsers.length > 0 && activeTab === "messages" && (
          <div className="px-4 py-1.5 text-xs text-muted-foreground italic bg-muted/50 shrink-0">
            {typingUsers.length === 1
              ? t("inbox.typing_one", { names: typingUsers.map((u) => u.user_name).join(", ") })
              : t("inbox.typing_many", { names: typingUsers.map((u) => u.user_name).join(", ") })}
          </div>
        )}

        {/* Composer */}
        {activeTab === "messages" && (
          <Composer
            conversationUuid={uuid}
            contact={conversation.contact}
            channel={channel}
            isWindowOpen={isWindowOpen}
            hasEcommerceStore={hasEcommerceStore}
            onSent={onSent}
            onError={setSendError}
          />
        )}
      </div>

      {/* ── Right panel ── */}
      <ConversationRightPanel
        contact={conversation.contact}
        contactName={contactName}
        status={status}
        agentName={assignedAgent?.name ?? null}
        messageCount={messages.length}
        allLabels={allLabels}
        activeLabels={labels}
        onToggleLabel={toggleLabel}
        assignedTo={assignedTo}
        onHandover={handover}
      />
    </div>
  )
}

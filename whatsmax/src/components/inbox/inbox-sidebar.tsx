"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { Inbox, Plus, RefreshCw, Search } from "lucide-react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/empty-state"
import { usePusherChannel, useRealtimeEnabled } from "@/hooks/use-pusher"
import { CHANNELS } from "@/lib/pusher.client"
import { CHANNEL_LABELS } from "./channel-icon"
import {
  FilterSidebar,
  FOLDERS,
  type SidebarLabel,
  type SidebarAccount,
} from "./filter-sidebar"
import {
  ConversationCard,
  conversationName,
  type ConversationListItem,
} from "./conversation-card"
import { NewConversationModal } from "./new-conversation-modal"
import { SoundPrefsMenu } from "./sound-prefs-menu"
import { playInboundSound } from "./notification-sound"

interface RawConversation {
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
  channelAccount: { channel: string } | null
  labels: { label: { id: number; name: string; color: string } }[]
  messages: { body: string | null; direction: string }[]
}

function normalize(c: RawConversation): ConversationListItem {
  return {
    id: c.id,
    uuid: c.uuid,
    status: c.status,
    unread_count: c.unread_count,
    last_message_at: c.last_message_at,
    contact: c.contact,
    channel: c.channelAccount?.channel ?? "whatsapp",
    last_message: c.messages[0] ? { body: c.messages[0].body } : null,
    labels: c.labels.map((l) => l.label),
  }
}

function ConversationSkeleton() {
  return (
    <div className="flex items-start gap-2.5 px-3 py-3 border-b border-border">
      <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
      <div className="flex-1 min-w-0 space-y-1.5">
        <Skeleton className="h-3.5 w-28" />
        <Skeleton className="h-3 w-44" />
      </div>
    </div>
  )
}

export function InboxSidebar({
  workspaceId,
  activeUuid,
  labels,
  channelAccounts,
}: {
  workspaceId: number
  activeUuid?: string
  labels: SidebarLabel[]
  channelAccounts: SidebarAccount[]
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const params = useSearchParams()
  const [search, setSearch] = useState("")
  const [showNew, setShowNew] = useState(false)
  const realtimeOn = useRealtimeEnabled()

  const filters = {
    folder: params.get("folder"),
    channel: params.get("channel"),
    account_id: params.get("account_id"),
    label: params.get("label"),
  }
  const qs = params.toString()

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["inbox", qs],
    queryFn: async () => {
      const res = await fetch(`/api/app/inbox?${qs}`)
      if (!res.ok) throw new Error("Failed to load conversations")
      return res.json() as Promise<{ data: RawConversation[]; total: number }>
    },
    // Realtime off (no admin Pusher config / pusher_enabled=false) → poll faster.
    refetchInterval: realtimeOn ? 30000 : 10000,
  })

  // New-message flash highlight (Index.jsx:243-248).
  const [flashing, setFlashing] = useState<Set<string>>(new Set())
  const flashTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())
  const flash = useCallback((key: string) => {
    setFlashing((prev) => new Set(prev).add(key))
    const existing = flashTimers.current.get(key)
    if (existing) clearTimeout(existing)
    flashTimers.current.set(
      key,
      setTimeout(() => {
        setFlashing((prev) => {
          const next = new Set(prev)
          next.delete(key)
          return next
        })
        flashTimers.current.delete(key)
      }, 2000)
    )
  }, [])
  useEffect(() => {
    const timers = flashTimers.current
    return () => {
      for (const t of timers.values()) clearTimeout(t)
    }
  }, [])

  usePusherChannel(CHANNELS.workspace(workspaceId), {
    "conversation.updated": () => refetch(),
    "message.sent": () => refetch(),
    "message.received": () => refetch(),
    // Laravel-named mirror of every inbound message in the workspace (see
    // lib/pusher.ts) — per-channel sound + list flash, whichever thread is open.
    MessageReceived: (d) => {
      const e = d as { channel?: string | null; conversation_uuid?: string; direction?: string }
      if (e.direction && e.direction !== "in") return
      playInboundSound(e.channel)
      if (e.conversation_uuid) flash(e.conversation_uuid)
      refetch()
    },
    MessageSent: () => refetch(),
    ConversationAssigned: () => refetch(),
  })

  const conversations = useMemo(() => (data?.data ?? []).map(normalize), [data])
  const total = data?.total ?? 0

  const filtered = search.trim()
    ? conversations.filter((c) => {
        const n = `${conversationName(c)} ${c.contact?.phone_e164 ?? ""}`.toLowerCase()
        return n.includes(search.toLowerCase())
      })
    : conversations

  function navigate(next: Record<string, string | number | null | undefined>) {
    const p = new URLSearchParams(qs)
    for (const [k, v] of Object.entries(next)) {
      if (v === null || v === undefined) p.delete(k)
      else p.set(k, String(v))
    }
    const query = p.toString()
    // Changing a filter keeps the open conversation (Show.jsx:1748-1751).
    const base = activeUuid ? `/app/inbox/${activeUuid}` : "/app/inbox"
    router.push(`${base}${query ? `?${query}` : ""}`)
  }

  const activeFolder = FOLDERS.find((f) => (f.key ?? null) === (filters.folder ?? null))
  const activeAccount = channelAccounts.find((a) => String(a.id) === String(filters.account_id))

  return (
    <div className="flex h-full">
      {showNew && <NewConversationModal onClose={() => setShowNew(false)} />}

      {/* ── Filter sidebar (w-48) ── */}
      <aside className="w-48 shrink-0 border-r border-border bg-card hidden md:flex flex-col overflow-hidden">
        <div className="px-3 py-3 border-b border-border flex items-center justify-between gap-1">
          <Link
            href="/app/inbox"
            className="text-sm font-bold text-foreground flex items-center gap-2 hover:text-emerald-700 dark:hover:text-emerald-400 transition"
          >
            <Inbox className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            {t("inbox.title")}
          </Link>
          <button
            onClick={() => setShowNew(true)}
            title={t("inbox.new_conversation")}
            className="h-7 w-7 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white flex items-center justify-center transition shrink-0"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
        <FilterSidebar
          filters={filters}
          labels={labels}
          channelAccounts={channelAccounts}
          onFolder={(k) => navigate({ folder: k, channel: null, label: null, account_id: null })}
          onChannel={(ch) =>
            navigate({ channel: filters.channel === ch ? null : ch, account_id: null })
          }
          onAccount={(id) =>
            navigate({
              account_id: String(filters.account_id) === String(id) ? null : id,
              channel: null,
            })
          }
          onLabel={(id) => navigate({ label: String(filters.label) === String(id) ? null : id })}
        />
      </aside>

      {/* ── Conversation list (w-72) ── */}
      <div className="w-full md:w-72 shrink-0 border-r border-border flex flex-col bg-card">
        <div className="px-3 py-2.5 border-b border-border space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-foreground flex items-center gap-1 flex-wrap">
              {t(activeFolder?.labelKey ?? "inbox.folder_all")}
              {filters.channel && (
                <span className="text-xs font-normal text-muted-foreground">
                  · {CHANNEL_LABELS[filters.channel] ?? filters.channel}
                </span>
              )}
              {activeAccount && (
                <span className="text-xs font-normal text-muted-foreground">
                  · {activeAccount.display_name || activeAccount.phone_number_id}
                </span>
              )}
            </span>
            <div className="flex items-center gap-1">
              <span className="text-xs text-muted-foreground tabular-nums">{total}</span>
              <SoundPrefsMenu />
              <button
                onClick={() => refetch()}
                className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition"
                title={t("inbox.refresh")}
              >
                <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
              </button>
            </div>
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("inbox.search_conversations")}
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-muted border-0 focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder:text-muted-foreground"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {isLoading ? (
            Array.from({ length: 6 }).map((_, i) => <ConversationSkeleton key={i} />)
          ) : filtered.length === 0 ? (
            <div className="py-10 px-4">
              <EmptyState
                icon={Inbox}
                title={t("inbox.no_conversations")}
                description={t("inbox.no_conversations_desc")}
              />
            </div>
          ) : (
            filtered.map((conv) => (
              <ConversationCard
                key={conv.id}
                conv={conv}
                isActive={conv.uuid === activeUuid}
                isFlashing={flashing.has(conv.uuid)}
                query={qs}
              />
            ))
          )}
        </div>
      </div>
    </div>
  )
}

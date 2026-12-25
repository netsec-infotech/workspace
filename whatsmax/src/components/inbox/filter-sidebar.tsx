"use client"

import {
  Inbox,
  User,
  MessageSquare,
  CheckCircle,
  Clock,
  type LucideIcon,
} from "lucide-react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { inboxChannels } from "@/modules/inbox/services/channel-registry"
import { ChannelBrandIcon, CHANNEL_LABELS } from "./channel-icon"

/** `labelKey` is an i18n key (Laravel Index.jsx `inbox.folder_*`). */
export const FOLDERS: { key: string | null; labelKey: string; icon: LucideIcon }[] = [
  { key: null, labelKey: "inbox.folder_all", icon: Inbox },
  { key: "mine", labelKey: "inbox.folder_mine", icon: User },
  { key: "unassigned", labelKey: "inbox.folder_unassigned", icon: MessageSquare },
  { key: "resolved", labelKey: "inbox.folder_resolved", icon: CheckCircle },
  { key: "snoozed", labelKey: "inbox.folder_snoozed", icon: Clock },
]

/** Channel filter chips — every inbox-capable channel in the registry. */
export const ALL_CHANNELS: string[] = inboxChannels().map((c) => c.key)

export interface InboxFiltersState {
  folder?: string | null
  channel?: string | null
  account_id?: string | number | null
  label?: string | number | null
}

export interface SidebarLabel {
  id: number
  name: string
  color: string
}

export interface SidebarAccount {
  id: number
  channel: string
  display_name?: string | null
  phone_number_id?: string | null
}

const activeCls =
  "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 font-semibold"
const idleCls =
  "text-muted-foreground hover:bg-muted"

export function FilterSidebar({
  filters,
  labels,
  channelAccounts = [],
  onFolder,
  onChannel,
  onAccount,
  onLabel,
}: {
  filters: InboxFiltersState
  labels: SidebarLabel[]
  channelAccounts?: SidebarAccount[]
  onFolder: (key: string | null) => void
  onChannel: (ch: string) => void
  onAccount: (id: number) => void
  onLabel: (id: number) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col h-full overflow-y-auto">
      {/* Views / folders */}
      <div className="p-2 border-b border-border">
        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-2 py-1.5">
          {t("inbox.views")}
        </p>
        {FOLDERS.map(({ key, labelKey, icon: Icon }) => (
          <button
            key={key ?? "all"}
            onClick={() => onFolder(key)}
            className={cn(
              "w-full flex items-center gap-2.5 px-2 py-2 rounded-lg text-sm transition",
              (filters.folder ?? null) === key ? activeCls : idleCls
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{t(labelKey)}</span>
          </button>
        ))}
      </div>

      {/* Channels */}
      <div className="p-2 border-b border-border">
        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-2 py-1.5">
          {t("inbox.channels")}
        </p>
        {ALL_CHANNELS.map((ch) => (
          <button
            key={ch}
            onClick={() => onChannel(ch)}
            className={cn(
              "w-full flex items-center gap-2.5 px-2 py-2 rounded-lg text-sm transition",
              filters.channel === ch ? activeCls : idleCls
            )}
          >
            <ChannelBrandIcon channel={ch} className="h-4 w-4 shrink-0" />
            <span>{CHANNEL_LABELS[ch] ?? ch}</span>
          </button>
        ))}
      </div>

      {/* Numbers (channel accounts) */}
      {channelAccounts.length > 0 && (
        <div className="p-2 border-b border-border">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-2 py-1.5">
            {t("inbox.numbers")}
          </p>
          {channelAccounts.map((account) => (
            <button
              key={account.id}
              onClick={() => onAccount(account.id)}
              className={cn(
                "w-full flex items-center gap-2.5 px-2 py-2 rounded-lg text-sm transition",
                String(filters.account_id) === String(account.id) ? activeCls : idleCls
              )}
            >
              <ChannelBrandIcon channel={account.channel} className="h-4 w-4 shrink-0" />
              <span className="truncate">
                {account.display_name || account.phone_number_id || account.channel}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Labels */}
      {labels.length > 0 && (
        <div className="p-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-2 py-1.5">
            {t("inbox.labels")}
          </p>
          {labels.map((label) => (
            <button
              key={label.id}
              onClick={() => onLabel(label.id)}
              className={cn(
                "w-full flex items-center gap-2.5 px-2 py-2 rounded-lg text-sm transition",
                String(filters.label) === String(label.id)
                  ? "bg-emerald-50 dark:bg-emerald-900/30 font-semibold"
                  : idleCls
              )}
            >
              <span
                className="h-3 w-3 rounded-full shrink-0 ring-1 ring-white "
                style={{ backgroundColor: label.color }}
              />
              <span className="truncate">{label.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

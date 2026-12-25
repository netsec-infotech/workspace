"use client"

import Link from "next/link"
import { Bot, User } from "lucide-react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { ChannelBrandIcon } from "./channel-icon"
import type { SidebarLabel } from "./filter-sidebar"

const STATUS_COLORS: Record<string, string> = {
  open: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300",
  pending: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  resolved: "bg-muted text-foreground",
  snoozed: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300",
}

const STATUS_LABEL_KEYS: Record<string, string> = {
  open: "inbox.status_open",
  pending: "inbox.status_pending",
  resolved: "inbox.status_resolved",
  snoozed: "inbox.status_snoozed",
}

export interface RightPanelContact {
  uuid?: string
  first_name: string | null
  last_name: string | null
  phone_e164: string | null
  email: string | null
  opt_in_whatsapp?: boolean
  opt_in_sms?: boolean
  opt_in_email?: boolean
}

export function ConversationRightPanel({
  contact,
  contactName,
  status,
  agentName,
  messageCount,
  allLabels,
  activeLabels,
  onToggleLabel,
  assignedTo,
  onHandover,
}: {
  contact: RightPanelContact | null
  contactName: string
  status: string
  agentName: string | null
  messageCount: number
  allLabels: SidebarLabel[]
  activeLabels: SidebarLabel[]
  onToggleLabel: (label: SidebarLabel) => void
  assignedTo: string
  onHandover: (mode: "human" | "bot") => void
}) {
  const { t } = useTranslation()
  return (
    <div className="w-60 shrink-0 border-l border-border bg-card hidden lg:flex flex-col overflow-y-auto">
      {/* Contact summary */}
      <div className="p-4 border-b border-border">
        <div className="flex items-center gap-2.5 mb-3">
          <div className="h-10 w-10 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center text-base font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
            {contactName[0]?.toUpperCase() ?? "?"}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground truncate">{contactName}</p>
            <p className="text-[11px] text-muted-foreground truncate">{contact?.phone_e164}</p>
          </div>
        </div>
        {contact?.email && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
            <ChannelBrandIcon channel="email" className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{contact.email}</span>
          </p>
        )}
        {contact?.uuid && (
          <Link
            href={`/app/contacts/${contact.uuid}`}
            className="text-xs text-emerald-700 hover:underline dark:text-emerald-400"
          >
            {t("inbox.view_full_profile")}
          </Link>
        )}
      </div>

      {/* Conversation meta */}
      <div className="p-4 border-b border-border">
        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">{t("inbox.conversation")}</p>
        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">{t("inbox.status")}</span>
            <span className={cn("rounded-full px-2 py-0.5 font-medium", STATUS_COLORS[status] ?? "bg-muted text-foreground")}>
              {STATUS_LABEL_KEYS[status] ? t(STATUS_LABEL_KEYS[status]) : status}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">{t("inbox.agent")}</span>
            <span className="font-medium text-foreground truncate max-w-[100px]">{agentName ?? "—"}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">{t("inbox.messages")}</span>
            <span className="font-medium text-foreground">{messageCount}</span>
          </div>
        </div>
      </div>

      {/* Labels / Tags */}
      {allLabels.length > 0 && (
        <div className="p-4 border-b border-border">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">{t("inbox.tags")}</p>
          <div className="flex flex-wrap gap-1.5">
            {allLabels.map((label) => {
              const active = activeLabels.some((l) => l.id === label.id)
              return (
                <button
                  key={label.id}
                  type="button"
                  onClick={() => onToggleLabel(label)}
                  title={active ? t("inbox.remove_label", { name: label.name }) : t("inbox.add_label", { name: label.name })}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition border",
                    active ? "text-white border-transparent" : "bg-transparent border-current opacity-40 hover:opacity-70"
                  )}
                  style={{
                    backgroundColor: active ? label.color : undefined,
                    color: active ? "white" : label.color,
                  }}
                >
                  {label.name}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Opt-ins */}
      <div className="p-4 border-b border-border">
        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">{t("inbox.opt_ins")}</p>
        {(
          [
            ["whatsapp", "WhatsApp", contact?.opt_in_whatsapp],
            ["sms", "SMS", contact?.opt_in_sms],
            ["email", t("common.email"), contact?.opt_in_email],
          ] as const
        ).map(([chKey, k, v]) => (
          <div key={k} className="flex items-center justify-between text-xs py-1">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <ChannelBrandIcon channel={chKey} className="h-3.5 w-3.5 shrink-0" />
              {k}
            </span>
            <span className={cn("font-semibold", v ? "text-green-700 dark:text-green-400" : "text-muted-foreground/60")}>
              {v ? t("common.yes") : t("common.no")}
            </span>
          </div>
        ))}
      </div>

      {/* AI Handover */}
      <div className="p-4">
        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">{t("inbox.ai_handover")}</p>
        <div className="flex items-center justify-between">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
              assignedTo === "human"
                ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"
                : "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300"
            )}
          >
            {assignedTo === "human" ? (
              <>
                <User className="h-3 w-3" /> {t("inbox.human")}
              </>
            ) : (
              <>
                <Bot className="h-3 w-3" /> {t("inbox.bot")}
              </>
            )}
          </span>
          {assignedTo === "human" ? (
            <button onClick={() => onHandover("bot")} className="text-xs text-emerald-700 dark:text-emerald-400 hover:underline">
              {t("inbox.back_to_bot")}
            </button>
          ) : (
            <button onClick={() => onHandover("human")} className="text-xs text-amber-700 dark:text-amber-400 hover:underline">
              {t("inbox.take_over")}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

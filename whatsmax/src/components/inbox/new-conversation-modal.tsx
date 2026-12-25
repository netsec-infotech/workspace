"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ChevronRight,
  Globe,
  Loader2,
  Mail,
  MessageSquarePlus,
  Phone,
  Search,
  Send,
  User,
  X,
} from "lucide-react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { channelCap } from "@/modules/inbox/services/channel-registry"
import { ChannelBrandIcon, CHANNEL_LABELS } from "./channel-icon"

interface Contact {
  id: number
  uuid?: string
  first_name: string | null
  last_name: string | null
  phone_e164: string | null
  email: string | null
  country?: string | null
}

interface ChannelAccount {
  id: number
  channel: string
  display_name?: string | null
  phone_number_id?: string | null
}

function contactDisplayName(c: Contact, unknownLabel = "Unknown") {
  return [c.first_name, c.last_name].filter(Boolean).join(" ") || c.phone_e164 || unknownLabel
}

function ContactAvatar({ contact }: { contact: Contact }) {
  const { t } = useTranslation()
  const name = contactDisplayName(contact, t("inbox.unknown_contact"))
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase() || "?"
  return (
    <div className="h-9 w-9 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center font-semibold text-emerald-700 dark:text-emerald-300 shrink-0 text-sm">
      {initials}
    </div>
  )
}

export function NewConversationModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [step, setStep] = useState<"contact" | "channel" | "compose">("contact")
  const [query, setQuery] = useState("")
  const [contacts, setContacts] = useState<Contact[]>([])
  const [loadingContacts, setLoadingContacts] = useState(false)
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null)
  const [channelAccounts, setChannelAccounts] = useState<ChannelAccount[]>([])
  const [loadingChannels, setLoadingChannels] = useState(false)
  const [selectedAccount, setSelectedAccount] = useState<ChannelAccount | null>(null)
  const [message, setMessage] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  const searchRef = useRef<HTMLInputElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    document.addEventListener("keydown", handler)
    return () => document.removeEventListener("keydown", handler)
  }, [onClose])

  useEffect(() => {
    setTimeout(() => searchRef.current?.focus(), 50)
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoadingContacts(true)
      fetch(`/api/app/contacts?search=${encodeURIComponent(query)}&perPage=20`)
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .then((d) => setContacts(Array.isArray(d) ? d : (d.data ?? [])))
        .catch(() => {})
        .finally(() => setLoadingContacts(false))
    }, 300)
    return () => clearTimeout(timer)
  }, [query])

  function selectContact(contact: Contact) {
    setSelectedContact(contact)
    setStep("channel")
    setLoadingChannels(true)
    fetch("/api/app/channel-accounts")
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setChannelAccounts(Array.isArray(d) ? d : []))
      .catch(() => {})
      .finally(() => setLoadingChannels(false))
  }

  function selectAccount(account: ChannelAccount) {
    setSelectedAccount(account)
    setStep("compose")
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedContact || !selectedAccount) return
    setError("")
    setSubmitting(true)
    try {
      const res = await fetch("/api/app/inbox/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contact_id: selectedContact.id,
          channel_account_id: selectedAccount.id,
          body: message.trim() || undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.message || t("inbox.something_went_wrong"))
      onClose()
      router.push(`/app/inbox/${data.uuid}`)
    } catch (err) {
      setError((err as Error).message)
      setSubmitting(false)
    }
  }

  const contactName = selectedContact ? contactDisplayName(selectedContact, t("inbox.unknown_contact")) : ""

  return (
    <div
      ref={overlayRef}
      onClick={(e) => {
        if (e.target === overlayRef.current) onClose()
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
    >
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg flex flex-col overflow-hidden max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center">
              <MessageSquarePlus className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-foreground">{t("inbox.new_conversation")}</h2>
              <p className="text-xs text-muted-foreground">
                {step === "contact" && t("inbox.search_select_contact")}
                {step === "channel" && t("inbox.pick_channel_for", { name: contactName })}
                {step === "compose" &&
                  t("inbox.message_via", {
                    channel: CHANNEL_LABELS[selectedAccount?.channel ?? ""] ?? selectedAccount?.channel,
                  })}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Breadcrumb */}
        <div className="flex items-center gap-1 px-5 py-2 bg-muted/50 text-xs text-muted-foreground shrink-0">
          <button
            onClick={() => setStep("contact")}
            className={cn(step === "contact" ? "text-emerald-700 dark:text-emerald-400 font-medium" : "hover:text-foreground", "transition")}
          >
            {t("inbox.step_contact")}
          </button>
          <ChevronRight className="h-3 w-3" />
          <button
            onClick={() => selectedContact && setStep("channel")}
            className={cn(
              "transition",
              step === "channel"
                ? "text-emerald-700 dark:text-emerald-400 font-medium"
                : selectedContact
                  ? "hover:text-foreground"
                  : "opacity-40 cursor-default"
            )}
          >
            {t("inbox.step_channel")}
          </button>
          <ChevronRight className="h-3 w-3" />
          <span className={step === "compose" ? "text-emerald-700 dark:text-emerald-400 font-medium" : "opacity-40"}>{t("inbox.step_compose")}</span>
        </div>

        {/* Step 1: Contact search */}
        {step === "contact" && (
          <div className="flex flex-col flex-1 overflow-hidden">
            <div className="px-4 py-3 border-b border-border shrink-0">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t("inbox.search_contact")}
                  className="w-full pl-9 pr-4 py-2 text-sm rounded-xl bg-muted border-0 focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder:text-muted-foreground"
                />
                {loadingContacts && (
                  <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground animate-spin" />
                )}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto min-h-[200px]">
              {!loadingContacts && contacts.length === 0 && (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <User className="h-8 w-8 mb-2 opacity-40" />
                  <p className="text-sm">{query ? t("inbox.no_contacts_found") : t("inbox.type_to_search_contacts")}</p>
                </div>
              )}
              {contacts.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => selectContact(c)}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition text-left border-b border-border last:border-0"
                >
                  <ContactAvatar contact={c} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{contactDisplayName(c)}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {c.phone_e164 && <span className="mr-2">{c.phone_e164}</span>}
                      {c.email && <span>{c.email}</span>}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground/60 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 2: Channel selection */}
        {step === "channel" && selectedContact && (
          <div className="flex flex-col flex-1 overflow-hidden">
            <div className="flex items-center gap-3 px-5 py-3 bg-muted/50 border-b border-border shrink-0">
              <ContactAvatar contact={selectedContact} />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground truncate">{contactName}</p>
                <p className="text-xs text-muted-foreground">{selectedContact.phone_e164 ?? selectedContact.email}</p>
              </div>
              <button
                onClick={() => setStep("contact")}
                className="ml-auto text-xs text-emerald-700 hover:underline dark:text-emerald-400 shrink-0"
              >
                {t("inbox.change")}
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {loadingChannels ? (
                <div className="flex items-center justify-center py-10">
                  <Loader2 className="h-6 w-6 text-emerald-700 dark:text-emerald-400 animate-spin" />
                </div>
              ) : channelAccounts.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-muted-foreground">
                  <p className="text-sm">{t("inbox.no_channels")}</p>
                  <Link
                    href="/app/inbox/setup"
                    className="mt-2 text-xs text-emerald-700 hover:underline dark:text-emerald-400"
                  >
                    {t("inbox.set_up_channel")}
                  </Link>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground mb-3">{t("inbox.select_channel")}</p>
                  {channelAccounts.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => selectAccount(acc)}
                      className="w-full flex items-center gap-3 p-3.5 rounded-xl border border-border hover:border-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 dark:hover:border-emerald-600 transition group"
                    >
                      <div className="h-10 w-10 rounded-xl bg-muted flex items-center justify-center shrink-0 group-hover:bg-emerald-100 dark:group-hover:bg-emerald-900/30 transition">
                        <ChannelBrandIcon channel={acc.channel} className="h-5 w-5" />
                      </div>
                      <div className="flex-1 text-left min-w-0">
                        <p className="text-sm font-medium text-foreground">
                          {acc.display_name || (CHANNEL_LABELS[acc.channel] ?? acc.channel)}
                        </p>
                        <p className="text-xs text-muted-foreground">{acc.phone_number_id ?? CHANNEL_LABELS[acc.channel]}</p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted-foreground/60 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Step 3: Compose */}
        {step === "compose" && selectedContact && selectedAccount && (
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="flex items-center gap-3 px-5 py-3 bg-muted/50 border-b border-border shrink-0">
              <ContactAvatar contact={selectedContact} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground truncate">{contactName}</p>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <ChannelBrandIcon channel={selectedAccount.channel} className="h-3 w-3 shrink-0" />
                  {selectedAccount.display_name || (CHANNEL_LABELS[selectedAccount.channel] ?? selectedAccount.channel)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep("channel")}
                className="text-xs text-emerald-700 hover:underline dark:text-emerald-400 shrink-0"
              >
                {t("inbox.change")}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="rounded-xl border border-border p-4 space-y-2 bg-card">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">{t("inbox.contact_details")}</p>
                {selectedContact.phone_e164 && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Phone className="h-4 w-4 shrink-0 text-muted-foreground" />
                    {selectedContact.phone_e164}
                  </div>
                )}
                {selectedContact.email && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
                    {selectedContact.email}
                  </div>
                )}
                {selectedContact.country && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Globe className="h-4 w-4 shrink-0 text-muted-foreground" />
                    {selectedContact.country}
                  </div>
                )}
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1.5">
                  {t("inbox.opening_message")}{" "}
                  <span className="font-normal text-muted-foreground">{t("inbox.optional_paren")}</span>
                </label>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={4}
                  placeholder={t("inbox.opening_message")}
                  className="w-full rounded-xl border border-input bg-muted/50 px-3 py-2.5 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder:text-muted-foreground"
                />
                {channelCap(selectedAccount.channel)?.requiresSessionWindow && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1.5 flex items-start gap-1">
                    <span className="shrink-0 mt-0.5">⚠️</span>
                    {t("inbox.whatsapp_freeform_warning")}
                  </p>
                )}
              </div>

              {error && <p className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-900/20 rounded-lg px-3 py-2">{error}</p>}
            </div>

            <div className="px-5 py-4 border-t border-border flex gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setStep("channel")}
                className="flex-1 rounded-xl border border-input px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted/50 transition"
              >
                {t("common.back")}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 transition flex items-center justify-center gap-2"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {submitting ? t("inbox.starting") : t("inbox.start_conversation")}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

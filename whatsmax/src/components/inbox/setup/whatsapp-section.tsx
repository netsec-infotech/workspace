"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import {
  AlertTriangle,
  Clock,
  FileText,
  Inbox,
  KeyRound,
  Phone,
  Trash2,
  Webhook,
  Loader2,
  RefreshCw,
  BadgeCheck,
  Pencil,
  MoreHorizontal,
  ShieldAlert,
  ShieldCheck,
  Wifi,
  WifiOff,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ChannelBrandIcon } from "@/components/inbox/channel-icon"
import { cn } from "@/lib/utils"
import { ChatbotAssign } from "./chatbot-assign"
import { CodeField, StatusBadge } from "./shared"
import type {
  ChatbotOption,
  ConnectedAccount,
  WabaView,
  WhatsappPhoneNumberView,
} from "./types"

const TONE = {
  ok: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
  pending:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  bad: "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-300",
  muted: "bg-muted text-muted-foreground",
} as const

type LucideIcon = React.ComponentType<{ className?: string }>

/** `label` is an i18n key (Setup.jsx `inbox.name_status_*`). */
const NAME_STATUS: Record<string, { label: string; tone: string; icon: LucideIcon }> = {
  APPROVED: { label: "inbox.name_status_approved", tone: TONE.ok, icon: ShieldCheck },
  AVAILABLE_WITHOUT_MOCK_UP: { label: "inbox.name_status_approved", tone: TONE.ok, icon: ShieldCheck },
  PENDING_REVIEW: { label: "inbox.name_status_under_review", tone: TONE.pending, icon: Clock },
  DECLINED: { label: "inbox.name_status_declined", tone: TONE.bad, icon: ShieldAlert },
  EXPIRED: { label: "inbox.name_status_expired", tone: TONE.bad, icon: ShieldAlert },
}

/** Overall phone status pill — same precedence as Laravel's PhoneStatusCard (`label` is an i18n key). */
function overallStatus(num: WhatsappPhoneNumberView): { label: string; tone: string; dot: string } {
  if (num.name_status === "PENDING_REVIEW")
    return { label: "inbox.overall_pending_review", tone: TONE.pending, dot: "bg-amber-400" }
  if (num.name_status === "DECLINED")
    return { label: "inbox.overall_name_declined", tone: TONE.bad, dot: "bg-red-500" }
  if (num.quality_rating === "RED")
    return { label: "inbox.overall_quality_issue", tone: TONE.bad, dot: "bg-red-500" }
  if (num.code_verification_status === "NOT_VERIFIED")
    return { label: "inbox.overall_not_verified", tone: TONE.muted, dot: "bg-muted-foreground" }
  if (num.name_status === "APPROVED" || num.name_status === "AVAILABLE_WITHOUT_MOCK_UP")
    return { label: "common.active", tone: TONE.ok, dot: "bg-emerald-500" }
  return { label: "inbox.overall_unknown", tone: TONE.muted, dot: "bg-muted-foreground" }
}

const QUALITY_CLASS: Record<string, string> = {
  GREEN: "text-emerald-700 dark:text-emerald-400",
  YELLOW: "text-amber-700 dark:text-amber-400",
  RED: "text-red-700 dark:text-red-400",
}

/** POST helper: returns the parsed body, toasting + throwing on failure. */
async function postJson(url: string, body: unknown, fallback: string) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data?.message || fallback)
  }
  return data as Record<string, unknown>
}

/** Register a Cloud API phone number (moves it out of PENDING). */
function RegisterPhoneDialog({
  phoneNumberId,
  open,
  onOpenChange,
}: {
  phoneNumberId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [pin, setPin] = useState("")
  const [saving, setSaving] = useState(false)

  function close() {
    onOpenChange(false)
    setPin("")
  }

  async function submit() {
    setSaving(true)
    try {
      const data = await postJson(
        "/api/app/whatsapp/phone-numbers/register",
        { phone_number_id: phoneNumberId, pin: pin.trim() || undefined },
        t("inbox.could_not_register_phone")
      )
      toast.success((data.message as string) || t("inbox.phone_registered"))
      close()
      router.refresh()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? onOpenChange(true) : close())}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("inbox.register_phone_number")}</DialogTitle>
          <DialogDescription>{t("inbox.register_phone_help")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label>{t("inbox.two_step_pin")}</Label>
          <Input
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
            placeholder="123456"
            inputMode="numeric"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={saving}>
            {t("common.cancel")}
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("inbox.register")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Request a verified display-name change with Meta. */
function DisplayNameDialog({
  phoneNumberId,
  currentName,
  open,
  onOpenChange,
}: {
  phoneNumberId: string
  currentName: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [name, setName] = useState(currentName ?? "")
  const [saving, setSaving] = useState(false)

  function close() {
    onOpenChange(false)
  }

  async function submit() {
    setSaving(true)
    try {
      const data = await postJson(
        "/api/app/whatsapp/phone-numbers/display-name",
        { phone_number_id: phoneNumberId, name: name.trim() },
        t("inbox.could_not_submit_display_name")
      )
      toast.success((data.message as string) || t("inbox.display_name_submitted"))
      close()
      router.refresh()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? onOpenChange(true) : close())}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("inbox.change_display_name")}</DialogTitle>
          <DialogDescription>{t("inbox.change_display_name_help")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label>{t("inbox.display_name")}</Label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("inbox.display_name_placeholder")}
            maxLength={100}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={saving}>
            {t("common.cancel")}
          </Button>
          <Button onClick={submit} disabled={saving || name.trim() === ""}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("inbox.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PhoneRow({
  num,
  account,
  chatbots,
}: {
  num: WhatsappPhoneNumberView
  account?: ConnectedAccount
  chatbots: ChatbotOption[]
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const nameInfo = num.name_status ? NAME_STATUS[num.name_status] : undefined
  const overall = overallStatus(num)
  const [refreshing, setRefreshing] = useState(false)
  const [registerOpen, setRegisterOpen] = useState(false)
  const [nameOpen, setNameOpen] = useState(false)
  const autoRefreshed = useRef(false)

  async function refreshStatus(silent = false) {
    setRefreshing(true)
    try {
      await postJson(
        "/api/app/whatsapp/phone-numbers/refresh-status",
        { phone_number_id: num.phone_number_id },
        t("inbox.could_not_refresh_status")
      )
      if (!silent) toast.success(t("inbox.status_refreshed"))
      router.refresh()
    } catch (e) {
      if (!silent) toast.error((e as Error).message)
    } finally {
      setRefreshing(false)
    }
  }

  // Auto-fetch from Meta once when the name status is still unknown (a number
  // synced from the phone_numbers edge carries no name_status yet).
  useEffect(() => {
    if (num.name_status || autoRefreshed.current) return
    autoRefreshed.current = true
    void refreshStatus(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [num.phone_number_id])

  return (
    <div className="bg-muted/40 rounded-lg border">
      <div className="flex items-start gap-3 px-3.5 py-3">
        <div className="mt-0.5 rounded-md bg-emerald-100 p-1.5 dark:bg-emerald-900/30">
          <Phone className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">{num.display_phone ?? "—"}</span>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border border-transparent px-2 py-0.5 text-[10px] font-medium",
                overall.tone
              )}
            >
              <span className={cn("h-1.5 w-1.5 rounded-full", overall.dot)} />
              {t(overall.label)}
            </span>
            {num.quality_rating && (
              <span className={`text-xs font-medium ${QUALITY_CLASS[num.quality_rating] ?? "text-muted-foreground"}`}>
                {num.quality_rating}
              </span>
            )}
            {num.account_mode && (
              <span className="text-muted-foreground inline-flex items-center gap-1 text-[10px]">
                {num.account_mode === "LIVE" ? (
                  <Wifi className="h-2.5 w-2.5" />
                ) : (
                  <WifiOff className="h-2.5 w-2.5" />
                )}
                {num.account_mode}
              </span>
            )}
          </div>
          <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-2 text-xs">
            <span>{num.verified_name ?? "—"}</span>
            {nameInfo && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium",
                  nameInfo.tone
                )}
              >
                <nameInfo.icon className="h-2.5 w-2.5 shrink-0" />
                {t(nameInfo.label)}
              </span>
            )}
          </div>
          {num.name_status === "PENDING_REVIEW" &&
            num.requested_verified_name &&
            num.requested_verified_name !== num.verified_name && (
              <div className="mt-1 flex items-center gap-1 text-[10px] text-amber-700 dark:text-amber-400">
                <Clock className="h-3 w-3 shrink-0" />
                <span>
                  {t("inbox.requested_label")} <strong>{num.requested_verified_name}</strong>{" "}
                  {t("inbox.under_review_suffix")}
                </span>
              </div>
            )}
          {num.name_status === "DECLINED" && (
            <div className="mt-1 flex items-center gap-1 text-[10px] text-red-700 dark:text-red-400">
              <ShieldAlert className="h-3 w-3 shrink-0" />
              <span>{t("inbox.name_declined_submit_menu")}</span>
            </div>
          )}
          <div className="text-muted-foreground mt-0.5 font-mono text-[10px]">
            {t("inbox.id_label")} {num.phone_number_id}
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0">
              {refreshing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <MoreHorizontal className="h-3.5 w-3.5" />
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => refreshStatus()} disabled={refreshing}>
              <RefreshCw className="mr-2 h-3.5 w-3.5" /> {t("inbox.refresh_status")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setRegisterOpen(true)}>
              <BadgeCheck className="mr-2 h-3.5 w-3.5" /> {t("inbox.register_number")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setNameOpen(true)}>
              <Pencil className="mr-2 h-3.5 w-3.5" /> {t("inbox.change_display_name")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {account && (
        <div className="border-t px-3.5 pt-2 pb-2.5">
          <span className="text-brand flex items-center gap-1 text-xs font-medium">
            <Inbox className="h-3 w-3" /> {t("inbox.active_in_inbox")}
          </span>
          {chatbots.length > 0 && (
            <ChatbotAssign
              channelAccountId={account.id}
              currentChatbotId={account.ai_chatbot_id}
              chatbots={chatbots}
            />
          )}
        </div>
      )}

      <RegisterPhoneDialog
        phoneNumberId={num.phone_number_id}
        open={registerOpen}
        onOpenChange={setRegisterOpen}
      />
      <DisplayNameDialog
        phoneNumberId={num.phone_number_id}
        currentName={num.requested_verified_name ?? num.verified_name}
        open={nameOpen}
        onOpenChange={setNameOpen}
      />
    </div>
  )
}

function WabaCard({
  waba,
  webhookGlobalUrl,
  accounts,
  chatbots,
}: {
  waba: WabaView
  webhookGlobalUrl: string
  accounts: ConnectedAccount[]
  chatbots: ChatbotOption[]
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const accountByPhone = new Map(accounts.map((a) => [a.phone_number_id ?? "", a]))
  const [syncing, setSyncing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [reregistering, setReregistering] = useState(false)
  const [reregisterMsg, setReregisterMsg] = useState<string | null>(null)

  // Manual WABAs verify against their own per-token endpoint; embedded-signup
  // WABAs share the global callback (registered automatically with Meta).
  const isManual = waba.connected_via === "manual"
  const webhookUrl = isManual && waba.webhook_url ? waba.webhook_url : webhookGlobalUrl

  async function syncPhoneNumbers() {
    setSyncing(true)
    try {
      const data = await postJson(
        "/api/app/whatsapp/phone-numbers/sync",
        { waba_id: waba.waba_id },
        t("inbox.could_not_sync_phones")
      )
      toast.success((data.message as string) || t("inbox.phones_synced"))
      router.refresh()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSyncing(false)
    }
  }

  async function disconnect() {
    setDeleting(true)
    try {
      const res = await fetch(`/api/app/whatsapp/waba/${waba.id}`, { method: "DELETE" })
      if (!res.ok) {
        const b = await res.json().catch(() => ({}))
        toast.error(b?.message || t("inbox.could_not_remove_waba"))
        return
      }
      toast.success(t("inbox.waba_removed"))
      router.refresh()
    } catch {
      toast.error(t("inbox.network_error"))
    } finally {
      setDeleting(false)
      setConfirmDelete(false)
    }
  }

  async function reregisterWebhook() {
    setReregistering(true)
    setReregisterMsg(null)
    try {
      const res = await fetch("/api/app/whatsapp/reregister-webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ waba_id: waba.id }),
      })
      const json = await res.json().catch(() => ({}))
      setReregisterMsg(json?.message ?? (res.ok ? t("inbox.webhook_reregistered") : t("inbox.failed")))
    } catch {
      setReregisterMsg(t("inbox.network_error"))
    } finally {
      setReregistering(false)
    }
  }

  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="bg-muted/50 flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="bg-background rounded-md border p-1 shadow-sm">
            <ChannelBrandIcon channel="whatsapp" className="h-5 w-5" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
              WABA
            </span>
            <code className="text-muted-foreground font-mono text-xs">{waba.waba_id}</code>
            <StatusBadge status={waba.status} />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="outline" size="sm" className="h-7 gap-1.5 text-xs" asChild>
            <Link href="/app/whatsapp/templates">
              <FileText className="h-3 w-3" /> {t("inbox.templates")}
            </Link>
          </Button>
          {confirmDelete ? (
            <>
              <Button
                variant="destructive"
                size="sm"
                className="h-7 text-xs"
                onClick={disconnect}
                disabled={deleting}
              >
                {deleting ? t("inbox.removing") : t("inbox.confirm")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setConfirmDelete(false)}
                disabled={deleting}
              >
                {t("common.cancel")}
              </Button>
            </>
          ) : (
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7 border-red-200 text-red-700 hover:text-red-700 dark:border-red-800 dark:text-red-400 dark:hover:text-red-400"
              title={t("inbox.remove_waba")}
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {confirmDelete && (
        <div className="flex items-start gap-2 border-b border-red-100 bg-red-50 px-4 py-2.5 text-xs text-red-700 dark:border-red-900/30 dark:bg-red-950/20 dark:text-red-400">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{t("inbox.remove_waba_warning")}</span>
        </div>
      )}

      <div className="space-y-4 p-4">
        <div className="space-y-2">
          <CodeField label={t("inbox.webhook_url")} value={webhookUrl} icon={Webhook} />
          {isManual && waba.webhook_verify_token && (
            <CodeField label={t("inbox.verify_token")} value={waba.webhook_verify_token} icon={KeyRound} />
          )}
          <p className="text-muted-foreground text-xs">
            {isManual ? t("inbox.manual_webhook_help") : t("inbox.registered_via_embedded")}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={reregisterWebhook}
              disabled={reregistering}
              className="text-brand flex items-center gap-1 text-xs font-medium transition hover:underline disabled:opacity-60"
            >
              <RefreshCw className={cn("h-3 w-3", reregistering && "animate-spin")} />
              {reregistering ? t("inbox.reregistering") : t("inbox.reregister_webhook")}
            </button>
            {reregisterMsg && <span className="text-muted-foreground text-xs">{reregisterMsg}</span>}
          </div>
        </div>

        <div>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-muted-foreground flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase">
              <Phone className="h-3 w-3" /> {t("inbox.phone_numbers")}
              <span className="bg-muted text-muted-foreground rounded-full px-1.5 py-0.5 text-[10px] font-semibold">
                {waba.phone_numbers.length}
              </span>
            </p>
            <button
              type="button"
              onClick={syncPhoneNumbers}
              disabled={syncing}
              className="text-brand flex items-center gap-1 text-xs font-medium transition hover:underline disabled:opacity-60"
            >
              <RefreshCw className={cn("h-3 w-3", syncing && "animate-spin")} />
              {syncing ? t("inbox.syncing") : t("inbox.sync_from_meta")}
            </button>
          </div>
          {waba.phone_numbers.length > 0 ? (
            <div className="space-y-2">
              {waba.phone_numbers.map((num) => (
                <PhoneRow
                  key={num.id}
                  num={num}
                  account={accountByPhone.get(num.phone_number_id)}
                  chatbots={chatbots}
                />
              ))}
            </div>
          ) : (
            <div className="text-muted-foreground rounded-lg border border-dashed py-6 text-center text-xs">
              <Phone className="mx-auto mb-2 h-5 w-5 opacity-40" />
              {t("inbox.no_phone_numbers_yet")}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export function WhatsAppSection({
  wabas,
  channelAccountsByWaba,
  chatbots,
  webhookGlobalUrl,
  onConnect,
}: {
  wabas: WabaView[]
  channelAccountsByWaba: Record<number, ConnectedAccount[]>
  chatbots: ChatbotOption[]
  webhookGlobalUrl: string
  onConnect: () => void
}) {
  const { t } = useTranslation()
  return (
    <Card>
      <CardHeader className="flex flex-row items-center gap-3 space-y-0">
        <div className="bg-background rounded-md border p-2 shadow-sm">
          <ChannelBrandIcon channel="whatsapp" className="h-4 w-4" />
        </div>
        <CardTitle className="text-sm">{t("inbox.whatsapp_business")}</CardTitle>
        <span className="bg-muted text-muted-foreground ml-auto rounded-full px-2 py-0.5 text-xs font-medium">
          {t("inbox.count_connected", { count: wabas.length })}
        </span>
      </CardHeader>
      <CardContent className="space-y-3">
        {wabas.length > 0 ? (
          wabas.map((waba) => (
            <WabaCard
              key={waba.id}
              waba={waba}
              webhookGlobalUrl={webhookGlobalUrl}
              accounts={channelAccountsByWaba[waba.id] ?? []}
              chatbots={chatbots}
            />
          ))
        ) : (
          <div className="py-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 opacity-60 dark:bg-emerald-900/30">
              <ChannelBrandIcon channel="whatsapp" className="h-6 w-6" />
            </div>
            <p className="text-muted-foreground mb-3 text-sm">{t("inbox.no_whatsapp_accounts")}</p>
            <Button variant="outline" size="sm" onClick={onConnect}>
              {t("inbox.connect_whatsapp")}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

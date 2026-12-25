"use client"

import { useCallback, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { AlertTriangle, KeyRound, Loader2, Webhook } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ChannelBrandIcon, CHANNEL_LABELS } from "@/components/inbox/channel-icon"
import { EmbeddedSignupButton } from "./embedded-signup-button"
import { CodeField } from "./shared"
import type { ChannelKey, MetaConfig } from "./types"

/**
 * Connect drawer for WhatsApp / Instagram / Messenger — port of the
 * WhatsAppSection form + AddInstagramForm + AddMessengerForm in Laravel's
 * Pages/Inbox/Setup.jsx. Two methods per channel:
 *   - "Connect with Meta": Facebook Login for Business (Embedded Signup)
 *   - "Manual setup": credentials pasted from the user's own Meta App
 */

type Method = "meta" | "manual"

async function postJson(url: string, payload: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
  })
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
  return { ok: res.ok, json }
}

/** First zod field error when the API answered with a validation failure. */
function errorMessage(json: Record<string, unknown>, fallback: string): string {
  const errors = json.errors as Record<string, string[] | undefined> | undefined
  const first = errors ? Object.values(errors).find((e) => e && e.length > 0)?.[0] : undefined
  return first ?? (typeof json.message === "string" ? json.message : fallback)
}

function ErrorLine({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 text-xs text-red-700 dark:text-red-400">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {children}
    </p>
  )
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-700 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{children}</span>
    </div>
  )
}

function WarningList({ warnings }: { warnings: string[] }) {
  const { t } = useTranslation()
  if (warnings.length === 0) return null
  return (
    <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-700 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
      <p className="font-semibold">{t("inbox.connected_with_warnings")}</p>
      {warnings.map((w, i) => (
        <p key={i} className="flex items-start gap-1.5">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {w}
        </p>
      ))}
    </div>
  )
}

function ManualField({
  label,
  help,
  ...input
}: { label: string; help?: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <Input {...input} className="font-mono text-xs" />
      {help && <p className="text-muted-foreground text-[10px] leading-relaxed">{help}</p>}
    </div>
  )
}

// ── WhatsApp ─────────────────────────────────────────────────────────────────

function WhatsappEmbedded({ meta, onDone }: { meta: MetaConfig; onDone: () => void }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [warning, setWarning] = useState<string | null>(null)

  const onCode = useCallback(
    async (code: string, wabaId: string | null, phoneNumberId: string | null) => {
      setError(null)
      setWarning(null)
      if (!wabaId) {
        setError(t("inbox.could_not_detect_waba"))
        return
      }
      setSubmitting(true)
      try {
        const { ok, json } = await postJson("/api/app/whatsapp/embedded-signup", {
          code,
          waba_id: wabaId,
          phone_number_id: phoneNumberId,
        })
        if (!ok) {
          setError(errorMessage(json, t("inbox.connection_failed")))
          return
        }
        router.refresh()
        if (typeof json.webhook_warning === "string" && json.webhook_warning) {
          // Connected, but keep the drawer open so the user sees why messages
          // may not arrive.
          setWarning(json.webhook_warning)
          toast.warning(t("inbox.channel_connected_with_warnings", { channel: "WhatsApp" }))
        } else {
          toast.success(t("inbox.waba_connected"))
          onDone()
        }
      } catch {
        setError(t("inbox.network_error_retry"))
      } finally {
        setSubmitting(false)
      }
    },
    [onDone, router, t]
  )

  if (!meta.metaConfigIdWhatsapp) {
    return (
      <Notice>{t("inbox.meta_app_not_configured")}</Notice>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-muted-foreground text-xs leading-relaxed">
        {t("inbox.authorize_whatsapp_help")}
      </p>
      <EmbeddedSignupButton
        configId={meta.metaConfigIdWhatsapp}
        appId={meta.metaAppId}
        channel="whatsapp"
        label={t("inbox.continue_meta_whatsapp")}
        disabled={submitting}
        onCode={onCode}
      />
      {submitting && (
        <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <Loader2 className="h-3 w-3 animate-spin" /> {t("inbox.connecting_whatsapp")}
        </p>
      )}
      {warning && <Notice>{warning}</Notice>}
      {error && <ErrorLine>{error}</ErrorLine>}
    </div>
  )
}

function ManualWhatsappForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [wabaId, setWabaId] = useState("")
  const [token, setToken] = useState("")
  const [phoneId, setPhoneId] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{
    webhook_url: string
    webhook_verify_token: string
    warning: string | null
  } | null>(null)

  async function submit() {
    if (!wabaId.trim() || !token.trim()) return
    setSubmitting(true)
    setError(null)
    setResult(null)
    try {
      const { ok, json } = await postJson("/api/app/whatsapp/manual", {
        waba_id: wabaId.trim(),
        access_token: token.trim(),
        phone_number_id: phoneId.trim() || null,
      })
      if (!ok) {
        setError(errorMessage(json, t("inbox.connection_failed")))
        return
      }
      router.refresh()
      toast.success(t("inbox.waba_connected"))
      setToken("")
      // Stay open: the user still has to paste the webhook URL + verify token
      // into their own Meta App.
      setResult({
        webhook_url: String(json.webhook_url ?? ""),
        webhook_verify_token: String(json.webhook_verify_token ?? ""),
        warning: typeof json.webhook_warning === "string" ? json.webhook_warning : null,
      })
    } catch {
      setError(t("inbox.network_error_retry"))
    } finally {
      setSubmitting(false)
    }
  }

  if (result) {
    return (
      <div className="space-y-3">
        <p className="text-muted-foreground text-xs leading-relaxed">
          {t("inbox.manual_webhook_help")}
        </p>
        <CodeField label={t("inbox.webhook_url")} value={result.webhook_url} icon={Webhook} />
        <CodeField label={t("inbox.verify_token")} value={result.webhook_verify_token} icon={KeyRound} />
        {result.warning && <Notice>{result.warning}</Notice>}
        <Button className="w-full" onClick={onDone}>
          {t("ui.done")}
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-muted-foreground text-xs leading-relaxed">
        {t("inbox.manual_whatsapp_help")}
      </p>
      <ManualField
        label={t("inbox.manual_waba_id")}
        help={t("inbox.manual_waba_id_help")}
        value={wabaId}
        onChange={(e) => setWabaId(e.target.value)}
        placeholder="1234567890123456"
        inputMode="numeric"
      />
      <ManualField
        label={t("inbox.manual_access_token")}
        help={t("inbox.manual_wa_token_help")}
        type="password"
        value={token}
        onChange={(e) => setToken(e.target.value)}
        placeholder="EAAG..."
        autoComplete="off"
      />
      <ManualField
        label={t("inbox.manual_phone_number_id")}
        help={t("inbox.manual_phone_number_id_help")}
        value={phoneId}
        onChange={(e) => setPhoneId(e.target.value)}
        placeholder="1234567890123456"
        inputMode="numeric"
      />
      <Button
        className="w-full bg-[#25D366] text-white hover:bg-[#1ebe5d]"
        onClick={submit}
        disabled={submitting || !wabaId.trim() || !token.trim()}
      >
        {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {submitting ? t("inbox.manual_connecting") : t("inbox.manual_connect")}
      </Button>
      {error && <ErrorLine>{error}</ErrorLine>}
    </div>
  )
}

// ── Instagram / Messenger ────────────────────────────────────────────────────

type SocialChannel = "instagram" | "messenger"

// i18n keys — AddInstagramForm / AddMessengerForm in Setup.jsx
const SOCIAL_COPY: Record<
  SocialChannel,
  { authorize: string; button: string; connecting: string; manual: string; mismatch: string }
> = {
  instagram: {
    authorize: "inbox.authorize_instagram_help",
    button: "inbox.continue_meta_instagram",
    connecting: "inbox.connecting_accounts",
    manual: "inbox.manual_ig_help",
    mismatch: "inbox.config_mismatch_instagram",
  },
  messenger: {
    authorize: "inbox.authorize_messenger_help",
    button: "inbox.continue_meta_messenger",
    connecting: "inbox.connecting_pages",
    manual: "inbox.manual_msgr_help",
    mismatch: "inbox.config_mismatch_messenger",
  },
}

function useSocialConnect(channel: SocialChannel, onDone: () => void) {
  const { t } = useTranslation()
  const router = useRouter()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])

  const run = useCallback(
    async (url: string, payload: unknown) => {
      setSubmitting(true)
      setError(null)
      setWarnings([])
      try {
        const { ok, json } = await postJson(url, payload)
        if (!ok) {
          setError(errorMessage(json, t("inbox.connection_failed")))
          return
        }
        router.refresh()
        const list = Array.isArray(json.warnings) ? json.warnings.map(String) : []
        if (list.length > 0) {
          // Connected, but webhook wiring failed — keep the drawer open so the
          // user actually sees why messages will not arrive.
          setWarnings(list)
          toast.warning(t("inbox.channel_connected_with_warnings", { channel: CHANNEL_LABELS[channel] }))
        } else {
          toast.success(t("inbox.channel_connected", { channel: CHANNEL_LABELS[channel] }))
          onDone()
        }
      } catch {
        setError(t("inbox.network_error_retry"))
      } finally {
        setSubmitting(false)
      }
    },
    [channel, onDone, router, t]
  )

  return { run, submitting, error, warnings }
}

function SocialEmbedded({
  channel,
  meta,
  onDone,
}: {
  channel: SocialChannel
  meta: MetaConfig
  onDone: () => void
}) {
  const { t } = useTranslation()
  const copy = SOCIAL_COPY[channel]
  const { run, submitting, error, warnings } = useSocialConnect(channel, onDone)
  const onCode = useCallback(
    (code: string) => run(`/api/app/inbox/setup/embedded-signup/${channel}`, { code }),
    [channel, run]
  )

  if (!meta.metaConfigIdSocial) {
    return (
      <Notice>{t("inbox.meta_app_social_not_configured")}</Notice>
    )
  }

  const configMismatch =
    meta.metaConfigIdWhatsapp && meta.metaConfigIdSocial === meta.metaConfigIdWhatsapp

  return (
    <div className="space-y-3">
      {configMismatch && (
        <Notice>
          <strong>{t("inbox.misconfiguration_label")}</strong> {t(copy.mismatch)}
        </Notice>
      )}
      <p className="text-muted-foreground text-xs leading-relaxed">{t(copy.authorize)}</p>
      <EmbeddedSignupButton
        configId={meta.metaConfigIdSocial}
        appId={meta.metaAppId}
        channel={channel}
        label={t(copy.button)}
        disabled={submitting}
        onCode={onCode}
      />
      {submitting && (
        <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <Loader2 className="h-3 w-3 animate-spin" /> {t(copy.connecting)}
        </p>
      )}
      <WarningList warnings={warnings} />
      {error && <ErrorLine>{error}</ErrorLine>}
    </div>
  )
}

function ManualSocialForm({ channel, onDone }: { channel: SocialChannel; onDone: () => void }) {
  const { t } = useTranslation()
  const [pageId, setPageId] = useState("")
  const [token, setToken] = useState("")
  const { run, submitting, error, warnings } = useSocialConnect(channel, onDone)

  const buttonColor =
    channel === "instagram"
      ? "bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700"
      : "bg-[#0866FF] hover:bg-[#0759e0]"

  return (
    <div className="space-y-3">
      <p className="text-muted-foreground text-xs leading-relaxed">{t(SOCIAL_COPY[channel].manual)}</p>
      <ManualField
        label={t("inbox.manual_page_id")}
        help={t("inbox.manual_page_id_help")}
        value={pageId}
        onChange={(e) => setPageId(e.target.value)}
        placeholder="1234567890123456"
        inputMode="numeric"
      />
      <ManualField
        label={t("inbox.manual_page_token")}
        type="password"
        value={token}
        onChange={(e) => setToken(e.target.value)}
        placeholder="EAAG..."
        autoComplete="off"
      />
      <Button
        className={`w-full text-white ${buttonColor}`}
        onClick={() =>
          run(`/api/app/inbox/setup/manual/${channel}`, {
            page_id: pageId.trim(),
            access_token: token.trim(),
          })
        }
        disabled={submitting || !pageId.trim() || !token.trim()}
      >
        {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {submitting ? t("inbox.manual_connecting") : t("inbox.manual_connect")}
      </Button>
      <WarningList warnings={warnings} />
      {error && <ErrorLine>{error}</ErrorLine>}
    </div>
  )
}

// ── Dialog ───────────────────────────────────────────────────────────────────

export function ConnectDialog({
  channel,
  open,
  onOpenChange,
  meta,
}: {
  channel: ChannelKey
  open: boolean
  onOpenChange: (open: boolean) => void
  meta: MetaConfig
}) {
  const { t } = useTranslation()
  const label = CHANNEL_LABELS[channel]
  const configId = channel === "whatsapp" ? meta.metaConfigIdWhatsapp : meta.metaConfigIdSocial
  // Laravel defaults to the Meta tab only when a config id exists.
  const [method, setMethod] = useState<Method>(configId ? "meta" : "manual")
  const close = useCallback(() => onOpenChange(false), [onOpenChange])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ChannelBrandIcon channel={channel} className="h-5 w-5" />
            {t("inbox.connect_channel", { channel: label })}
          </DialogTitle>
          <DialogDescription>{t("inbox.connect_dialog_desc")}</DialogDescription>
        </DialogHeader>

        <Tabs value={method} onValueChange={(v) => setMethod(v as Method)}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="meta">{t("inbox.method_meta")}</TabsTrigger>
            <TabsTrigger value="manual">{t("inbox.method_manual")}</TabsTrigger>
          </TabsList>

          <TabsContent value="meta" className="pt-2">
            {channel === "whatsapp" ? (
              <WhatsappEmbedded meta={meta} onDone={close} />
            ) : (
              <SocialEmbedded channel={channel} meta={meta} onDone={close} />
            )}
          </TabsContent>

          <TabsContent value="manual" className="pt-2">
            {channel === "whatsapp" ? (
              <ManualWhatsappForm onDone={close} />
            ) : (
              <ManualSocialForm channel={channel} onDone={close} />
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}

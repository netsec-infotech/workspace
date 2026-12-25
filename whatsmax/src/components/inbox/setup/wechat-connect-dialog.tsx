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
import { ChannelBrandIcon } from "@/components/inbox/channel-icon"
import { CodeField } from "./shared"

/**
 * WeChat Official Account connect drawer.
 *
 * WeChat gets its own dialog for the same reason Telegram does — no Meta app, no
 * embedded signup, nothing to choose between — but its flow has a second half
 * the other channels do not: WeChat has no API to register a callback URL, so
 * once the credentials are accepted the dialog switches to showing the URL and
 * Token the admin has to paste into the console themselves. Closing it early
 * loses nothing: the same pair stays on the account card.
 */

interface ConnectResult {
  webhook_url: string
  verify_token: string
  encrypt_mode: string
  warnings: string[]
}

export function WechatConnectDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [appId, setAppId] = useState("")
  const [appSecret, setAppSecret] = useState("")
  const [aesKey, setAesKey] = useState("")
  const [displayName, setDisplayName] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ConnectResult | null>(null)

  const reset = useCallback(() => {
    setAppId("")
    setAppSecret("")
    setAesKey("")
    setDisplayName("")
    setError(null)
    setResult(null)
  }, [])

  const close = useCallback(() => {
    reset()
    onOpenChange(false)
  }, [onOpenChange, reset])

  const submit = useCallback(async () => {
    if (!appId.trim() || !appSecret.trim()) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch("/api/app/inbox/setup/wechat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          app_id: appId.trim(),
          app_secret: appSecret.trim(),
          encoding_aes_key: aesKey.trim(),
          display_name: displayName.trim(),
        }),
      })
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
      if (!res.ok) {
        const errors = json.errors as Record<string, string[] | undefined> | undefined
        const first = errors ? Object.values(errors).find((e) => e && e.length > 0)?.[0] : undefined
        setError(
          first ?? (typeof json.message === "string" ? json.message : t("inbox.connection_failed"))
        )
        return
      }

      router.refresh()
      toast.success(t("inbox.channel_connected", { channel: "WeChat" }))
      // Stay open: the callback URL and Token below still have to be pasted into
      // the Official Account console before any message arrives.
      setResult({
        webhook_url: String(json.webhook_url ?? ""),
        verify_token: String(json.verify_token ?? ""),
        encrypt_mode: String(json.encrypt_mode ?? "plain"),
        warnings: Array.isArray(json.warnings) ? json.warnings.map(String) : [],
      })
      setAppSecret("")
    } catch {
      setError(t("inbox.network_error_retry"))
    } finally {
      setSubmitting(false)
    }
  }, [aesKey, appId, appSecret, displayName, router, t])

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) reset()
        onOpenChange(v)
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ChannelBrandIcon channel="wechat" className="h-5 w-5" />
            {t("inbox.connect_channel", { channel: "WeChat" })}
          </DialogTitle>
          <DialogDescription>{t("inbox.wechat_connect_desc")}</DialogDescription>
        </DialogHeader>

        {result ? (
          <div className="space-y-3">
            <p className="text-muted-foreground text-xs leading-relaxed">
              {t("inbox.wechat_server_config_help")}
            </p>
            <CodeField label={t("inbox.webhook_url")} value={result.webhook_url} icon={Webhook} />
            <CodeField label={t("inbox.wechat_token")} value={result.verify_token} icon={KeyRound} />
            <p className="text-muted-foreground text-[10px] leading-relaxed">
              {result.encrypt_mode === "safe"
                ? t("inbox.wechat_mode_safe_help")
                : t("inbox.wechat_mode_plain_help")}
            </p>
            {result.warnings.length > 0 && (
              <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-700 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
                {result.warnings.map((w, i) => (
                  <p key={i} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {w}
                  </p>
                ))}
              </div>
            )}
            <Button className="w-full" onClick={close}>
              {t("ui.done")}
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <ol className="text-muted-foreground list-decimal space-y-1 pl-4 text-xs leading-relaxed">
              <li>{t("inbox.wechat_step_console")}</li>
              <li>{t("inbox.wechat_step_credentials")}</li>
              <li>{t("inbox.wechat_step_paste_back")}</li>
            </ol>

            <Field
              label={t("inbox.wechat_app_id")}
              help={t("inbox.wechat_app_id_help")}
              value={appId}
              onChange={(e) => setAppId(e.target.value)}
              placeholder="wx1234567890abcdef"
              autoComplete="off"
              spellCheck={false}
            />
            <Field
              label={t("inbox.wechat_app_secret")}
              help={t("inbox.wechat_app_secret_help")}
              type="password"
              value={appSecret}
              onChange={(e) => setAppSecret(e.target.value)}
              autoComplete="off"
            />
            <Field
              label={t("inbox.wechat_aes_key")}
              help={t("inbox.wechat_aes_key_help")}
              value={aesKey}
              onChange={(e) => setAesKey(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
            <Field
              label={t("inbox.wechat_display_name")}
              help={t("inbox.wechat_display_name_help")}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />

            <Button
              className="w-full bg-[#07C160] text-white hover:bg-[#06a854]"
              onClick={() => void submit()}
              disabled={submitting || !appId.trim() || !appSecret.trim()}
            >
              {submitting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <KeyRound className="mr-2 h-4 w-4" />
              )}
              {submitting ? t("inbox.manual_connecting") : t("inbox.manual_connect")}
            </Button>

            {error && (
              <p className="flex items-start gap-1.5 text-xs text-red-700 dark:text-red-400">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Field({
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

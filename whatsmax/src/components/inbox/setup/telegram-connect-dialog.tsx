"use client"

import { useCallback, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { AlertTriangle, KeyRound, Loader2 } from "lucide-react"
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
 * Telegram connect drawer.
 *
 * Telegram gets its own dialog rather than a tab in `ConnectDialog` because it
 * shares none of that flow: there is no Meta app, no embedded signup and no
 * "manual vs authorized" choice — a bot token from @BotFather is the only way
 * in. The token is validated and the webhook registered server-side, so the
 * only thing this form has to do is collect one string and then show where
 * Telegram will be delivering.
 */
export function TelegramConnectDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [token, setToken] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [webhookUrl, setWebhookUrl] = useState<string | null>(null)

  const reset = useCallback(() => {
    setToken("")
    setError(null)
    setWarnings([])
    setWebhookUrl(null)
  }, [])

  const submit = useCallback(async () => {
    const value = token.trim()
    if (!value) return
    setSubmitting(true)
    setError(null)
    setWarnings([])
    try {
      const res = await fetch("/api/app/inbox/setup/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ bot_token: value }),
      })
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
      if (!res.ok) {
        const errors = json.errors as Record<string, string[] | undefined> | undefined
        const first = errors ? Object.values(errors).find((e) => e && e.length > 0)?.[0] : undefined
        setError(first ?? (typeof json.message === "string" ? json.message : t("inbox.connection_failed")))
        return
      }

      router.refresh()
      const list = Array.isArray(json.warnings) ? json.warnings.map(String) : []
      const name = typeof json.name === "string" ? json.name : "Telegram"

      if (list.length > 0) {
        // Connected, but the webhook did not register — keep the drawer open so
        // the user sees why messages will not arrive.
        setWarnings(list)
        setWebhookUrl(typeof json.webhook_url === "string" ? json.webhook_url : null)
        toast.warning(t("inbox.channel_connected_with_warnings", { channel: "Telegram" }))
        return
      }

      toast.success(t("inbox.channel_connected", { channel: name }))
      reset()
      onOpenChange(false)
    } catch {
      setError(t("inbox.network_error_retry"))
    } finally {
      setSubmitting(false)
    }
  }, [onOpenChange, reset, router, t, token])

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
            <ChannelBrandIcon channel="telegram" className="h-5 w-5" />
            {t("inbox.connect_channel", { channel: "Telegram" })}
          </DialogTitle>
          <DialogDescription>{t("inbox.telegram_connect_desc")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <ol className="text-muted-foreground list-decimal space-y-1 pl-4 text-xs leading-relaxed">
            <li>{t("inbox.telegram_step_botfather")}</li>
            <li>{t("inbox.telegram_step_newbot")}</li>
            <li>{t("inbox.telegram_step_paste")}</li>
          </ol>

          <div className="space-y-1.5">
            <Label className="text-xs">{t("inbox.telegram_bot_token")}</Label>
            <Input
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="123456789:AAH..."
              type="password"
              autoComplete="off"
              spellCheck={false}
              className="font-mono text-xs"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !submitting) void submit()
              }}
            />
            <p className="text-muted-foreground text-[10px] leading-relaxed">
              {t("inbox.telegram_bot_token_help")}
            </p>
          </div>

          <Button
            className="w-full bg-[#26A5E4] text-white hover:bg-[#1f8ec4]"
            onClick={() => void submit()}
            disabled={submitting || !token.trim()}
          >
            {submitting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <KeyRound className="mr-2 h-4 w-4" />
            )}
            {submitting ? t("inbox.manual_connecting") : t("inbox.manual_connect")}
          </Button>

          {warnings.length > 0 && (
            <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-700 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
              <p className="font-semibold">{t("inbox.connected_with_warnings")}</p>
              {warnings.map((w, i) => (
                <p key={i} className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {w}
                </p>
              ))}
            </div>
          )}

          {webhookUrl && <CodeField label={t("inbox.webhook_url")} value={webhookUrl} />}

          {error && (
            <p className="flex items-start gap-1.5 text-xs text-red-700 dark:text-red-400">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

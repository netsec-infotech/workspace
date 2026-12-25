"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { AlertTriangle, Check, Loader2, RefreshCw, ShieldCheck, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ChatbotAssign } from "./chatbot-assign"
import { StatusBadge } from "./shared"
import type { ChatbotOption, ConnectedAccount } from "./types"

/**
 * Connected Instagram / Messenger / Telegram / WeChat account row — port of `AccountRow`
 * in Laravel's Pages/Inbox/Setup.jsx: chatbot assignment, webhook health check,
 * re-subscribe, and disconnect with an inline confirm + warning. All three
 * channels answer the same endpoints in the same shape, so the row is shared;
 * only the health-check keys differ, which `CHECK_LABEL` covers.
 */

interface HealthCheck {
  key: string
  ok: boolean
  severity: "error" | "warning" | "info"
  detail: string
}

type HealthState = null | "loading" | { error: string } | { checks: HealthCheck[] }

// i18n keys — Setup.jsx `inbox.health_*`
const CHECK_LABEL: Record<string, string> = {
  app_credentials: "inbox.health_app_credentials",
  app_subscription: "inbox.health_app_subscription",
  page_subscription: "inbox.health_page_subscription",
  queue_worker: "inbox.health_queue_worker",
  last_inbound: "inbox.health_last_inbound",
  // Telegram-only checks (telegram-connect.ts).
  bot_token: "inbox.health_bot_token",
  webhook: "inbox.health_webhook",
  // WeChat-only checks (wechat-connect.ts); `app_credentials` is shared with Meta.
  access_token: "inbox.health_access_token",
  encrypt_mode: "inbox.health_encrypt_mode",
  credentials: "inbox.health_app_credentials",
}

export function AccountCard({
  account,
  chatbots,
}: {
  account: ConnectedAccount
  chatbots: ChatbotOption[]
}) {
  const { t } = useTranslation()
  const CHECK_FAILED = t("inbox.webhook_check_failed")
  const router = useRouter()
  const [confirm, setConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [health, setHealth] = useState<HealthState>(null)
  const [resubscribing, setResubscribing] = useState(false)

  async function disconnect() {
    setDeleting(true)
    try {
      const res = await fetch(`/api/app/channel-accounts/${account.id}`, { method: "DELETE" })
      if (!res.ok) {
        const b = await res.json().catch(() => ({}))
        toast.error(b?.message || t("inbox.could_not_disconnect"))
        return
      }
      toast.success(t("inbox.account_disconnected"))
      router.refresh()
    } catch {
      toast.error(t("inbox.could_not_disconnect"))
    } finally {
      setDeleting(false)
      setConfirm(false)
    }
  }

  async function runHealthCheck() {
    setHealth("loading")
    try {
      const res = await fetch(`/api/app/channel-accounts/${account.id}/webhook-health`, {
        headers: { Accept: "application/json" },
      })
      if (!res.ok) {
        setHealth({ error: CHECK_FAILED })
        return
      }
      const json = (await res.json()) as { checks?: HealthCheck[] }
      setHealth({ checks: json.checks ?? [] })
    } catch {
      setHealth({ error: CHECK_FAILED })
    }
  }

  async function runResubscribe() {
    setResubscribing(true)
    try {
      const res = await fetch(`/api/app/channel-accounts/${account.id}/resubscribe`, {
        method: "POST",
        headers: { Accept: "application/json" },
      })
      if (res.ok) {
        await runHealthCheck() // show the post-repair state
      } else {
        const b = await res.json().catch(() => ({}))
        setHealth({ error: b?.message || CHECK_FAILED })
      }
    } catch {
      setHealth({ error: CHECK_FAILED })
    } finally {
      setResubscribing(false)
    }
  }

  return (
    <div className="bg-muted/40 overflow-hidden rounded-lg border">
      <div className="flex items-start justify-between gap-3 px-3.5 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">{account.display_name}</span>
            <StatusBadge status={account.status} />
          </div>
          {account.page_id && (
            <div className="text-muted-foreground mt-0.5 font-mono text-xs">
              {t(account.identifier_label_key ?? "inbox.page_id_label")} {account.page_id}
            </div>
          )}
          {chatbots.length > 0 && (
            <ChatbotAssign
              channelAccountId={account.id}
              currentChatbotId={account.ai_chatbot_id}
              chatbots={chatbots}
            />
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {confirm ? (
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
                onClick={() => setConfirm(false)}
                disabled={deleting}
              >
                {t("common.cancel")}
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7"
                title={t("inbox.webhook_check")}
                onClick={runHealthCheck}
                disabled={health === "loading"}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7"
                title={t("inbox.webhook_resubscribe")}
                onClick={runResubscribe}
                disabled={resubscribing}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${resubscribing ? "animate-spin" : ""}`} />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7 border-red-200 text-red-700 hover:text-red-700 dark:border-red-800 dark:text-red-400 dark:hover:text-red-400"
                title={t("inbox.disconnect")}
                onClick={() => setConfirm(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
        </div>
      </div>

      {confirm && (
        <div className="flex items-start gap-2 border-t border-red-100 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/30 dark:bg-red-950/20 dark:text-red-400">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{t("inbox.account_remove_warning")}</span>
        </div>
      )}

      {health === "loading" && (
        <div className="text-muted-foreground flex items-center gap-1.5 border-t px-3.5 py-2 text-xs">
          <Loader2 className="h-3 w-3 animate-spin" /> {t("inbox.webhook_checking")}
        </div>
      )}

      {health && health !== "loading" && (
        <div className="bg-background/60 space-y-1.5 border-t px-3.5 py-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">{t("inbox.webhook_health_title")}</span>
            <button
              type="button"
              onClick={() => setHealth(null)}
              className="text-muted-foreground hover:text-foreground transition"
              aria-label={t("common.dismiss")}
            >
              <X className="h-3 w-3" />
            </button>
          </div>
          {"error" in health ? (
            <p className="flex items-start gap-1.5 text-xs text-red-700 dark:text-red-400">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {health.error}
            </p>
          ) : (
            health.checks.map((check) => {
              const tone = check.ok
                ? "text-muted-foreground"
                : check.severity === "error"
                  ? "text-red-700 dark:text-red-400"
                  : "text-amber-700 dark:text-amber-400"
              return (
                <div key={check.key} className={`flex items-start gap-1.5 text-xs ${tone}`}>
                  {check.ok ? (
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>
                    <strong>{CHECK_LABEL[check.key] ? t(CHECK_LABEL[check.key]) : check.key}:</strong> {check.detail}
                  </span>
                </div>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}

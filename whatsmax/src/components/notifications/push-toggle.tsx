"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { BellRing, BellOff, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  isSubscribed,
  pushSupported,
  subscribeToPush,
  unsubscribeFromPush,
} from "@/lib/push-client"

/**
 * Browser push opt-in — the counterpart of the Laravel notification settings
 * toggle that called subscribeToPush()/unsubscribeFromPush(). Like Laravel's
 * Settings/Notifications.jsx it is coupled to the `new_message/web_push`
 * preference: enabling persists the preference only after the browser really
 * subscribed; disabling unsubscribes and records the opt-out.
 *
 * Renders nothing on browsers without the Push API rather than showing a control
 * that cannot work.
 */
async function savePushPreference(enabled: boolean): Promise<void> {
  await fetch("/api/app/notifications/preferences", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      preferences: [{ event: "new_message", channel: "web_push", enabled }],
    }),
  }).catch(() => {})
}

export function PushToggle() {
  const { t } = useTranslation()
  const [supported, setSupported] = useState(false)
  const [subscribed, setSubscribed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [checked, setChecked] = useState(false)

  // Probe in an effect, never during render: both reads touch browser APIs that
  // do not exist on the server.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const ok = pushSupported()
      const active = ok ? await isSubscribed() : false
      if (cancelled) return
      setSupported(ok)
      setSubscribed(active)
      setChecked(true)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  if (!checked || !supported) return null

  async function toggle() {
    setBusy(true)
    try {
      if (subscribed) {
        await unsubscribeFromPush()
        await savePushPreference(false)
        setSubscribed(false)
        toast.success(t("settings.push_off_success"))
      } else {
        const result = await subscribeToPush()
        if (result.ok) {
          await savePushPreference(true)
          setSubscribed(true)
          toast.success(t("settings.push_on_success"))
        } else {
          toast.error(result.message || t("settings.push_toggle_failed"))
        }
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button variant="outline" onClick={toggle} disabled={busy}>
      {busy ? (
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      ) : subscribed ? (
        <BellOff className="mr-2 h-4 w-4" />
      ) : (
        <BellRing className="mr-2 h-4 w-4" />
      )}
      {subscribed ? t("settings.push_disable_alerts") : t("settings.push_enable_alerts")}
    </Button>
  )
}

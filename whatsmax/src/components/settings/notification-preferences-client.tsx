"use client"

import { useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { ArrowLeft, Mail, Smartphone } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { Card, CardContent } from "@/components/ui/card"
import { PageHeader } from "@/components/page-header"
import { subscribeToPush, unsubscribeFromPush } from "@/lib/push-client"
import {
  PREFERENCE_EVENTS,
  preferenceAvailable,
  type PreferenceChannel,
  type PreferenceEvent,
} from "@/lib/notification-types"

/**
 * Settings → Notifications — port of Pages/client/Settings/Notifications.jsx:
 * a 5 events × (mail, web_push) grid, default on, one POST per toggle. The
 * `new_message/web_push` switch doubles as the browser push opt-in: the
 * preference is only persisted once a browser subscription actually exists.
 */

type PreferenceMap = Record<string, Record<string, boolean>>

// Settings/Notifications.jsx CHANNELS / EVENT_TYPES label keys.
const CHANNELS: { key: PreferenceChannel; labelKey: string; icon: typeof Mail }[] = [
  { key: "mail", labelKey: "common.email", icon: Mail },
  { key: "web_push", labelKey: "settings.channel_web_push", icon: Smartphone },
]

export function NotificationPreferencesClient({ preferences }: { preferences: PreferenceMap }) {
  const { t } = useTranslation()
  const [prefs, setPrefs] = useState<PreferenceMap>(preferences)
  const [busy, setBusy] = useState<string | null>(null)
  const [pushError, setPushError] = useState("")

  const isEnabled = (event: string, channel: string) => prefs[event]?.[channel] ?? true

  async function persist(event: PreferenceEvent, channel: PreferenceChannel, enabled: boolean) {
    const res = await fetch("/api/app/notifications/preferences", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferences: [{ event, channel, enabled }] }),
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      toast.error(body?.message || t("settings.preference_update_failed"))
      return false
    }
    setPrefs((prev) => ({ ...prev, [event]: { ...(prev[event] ?? {}), [channel]: enabled } }))
    toast.success(t("settings.preferences_updated"))
    return true
  }

  async function toggle(event: PreferenceEvent, channel: PreferenceChannel) {
    const key = `${event}/${channel}`
    const next = !isEnabled(event, channel)
    setBusy(key)
    setPushError("")
    try {
      if (event === "new_message" && channel === "web_push") {
        if (!next) {
          // Turning OFF: unsubscribe (best effort), then record the intent.
          await unsubscribeFromPush().catch(() => {})
        } else {
          // Turning ON: only persist once the browser really is subscribed.
          const result = await subscribeToPush()
          if (!result.ok) {
            setPushError(result.message || t("settings.push_unavailable"))
            return
          }
        }
      }
      await persist(event, channel, next)
    } catch (err) {
      setPushError(
        t("settings.push_enable_error", {
          error: (err as Error).message || t("settings.push_subscription_failed"),
        })
      )
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader
        title={t("settings.notif_preferences")}
        description={t("settings.notif_subtitle")}
      />

      <Card className="overflow-hidden py-0">
        <CardContent className="p-0">
          <div className="bg-muted/50 text-muted-foreground grid grid-cols-[1fr_repeat(2,88px)] items-center border-b px-5 py-3 text-xs font-semibold tracking-wider uppercase">
            <span>{t("notifications.col_event")}</span>
            {CHANNELS.map((ch) => (
              <span key={ch.key} className="flex items-center justify-center gap-1">
                <ch.icon className="size-3.5" /> {t(ch.labelKey)}
              </span>
            ))}
          </div>

          {PREFERENCE_EVENTS.map((event) => (
            <div
              key={event}
              className="grid grid-cols-[1fr_repeat(2,88px)] items-center border-b px-5 py-4 last:border-b-0"
            >
              <div className="pr-4">
                <p className="text-sm font-medium">{t(`settings.notif_event_${event}_label`)}</p>
                <p className="text-muted-foreground text-xs">
                  {t(`settings.notif_event_${event}_desc`)}
                </p>
              </div>
              {CHANNELS.map((ch) =>
                preferenceAvailable(event, ch.key) ? (
                  <div key={ch.key} className="flex justify-center">
                    <Switch
                      checked={isEnabled(event, ch.key)}
                      disabled={busy !== null}
                      onCheckedChange={() => toggle(event, ch.key)}
                      aria-label={t("settings.notif_aria_toggle", {
                        event: t(`settings.notif_event_${event}_label`),
                        channel: t(ch.labelKey),
                      })}
                    />
                  </div>
                ) : (
                  <div key={ch.key} className="flex justify-center">
                    <span className="text-muted-foreground/50" title={t("settings.notif_not_available")}>
                      —
                    </span>
                  </div>
                )
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <p className="text-muted-foreground text-xs">
        {t("settings.push_permission_hint")}
      </p>

      {pushError && <p className="text-destructive text-xs">{pushError}</p>}

      <Link
        href="/app/settings"
        className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" /> {t("settings.back_to_settings")}
      </Link>
    </div>
  )
}

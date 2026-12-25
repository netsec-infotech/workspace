"use client"

import { useEffect } from "react"
import Script from "next/script"

/**
 * OneSignal web SDK bootstrap — port of the `@if(config('services.onesignal.app_id'))`
 * block in resources/views/app.blade.php plus hooks/useOneSignal.js:
 *  - init the v16 SDK with the admin-configured app id;
 *  - repair a stale subscription (granted permission, no token);
 *  - suppress foreground pushes while the inbox is open (realtime shows them);
 *  - `OneSignal.login(userId)` once a confirmed push subscription exists, so
 *    the server can target `include_external_user_ids: [userId]`;
 *  - prompt for permission once, shortly after load.
 * Renders nothing when OneSignal is not configured.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    OneSignalDeferred?: Array<(oneSignal: any) => void | Promise<void>>
    OneSignal?: any
    osLogin?: () => Promise<void>
    __oneSignalBooted?: boolean
  }
}

export function OneSignalInit({
  appId,
  userId,
  allowLocalhost = false,
}: {
  appId: string
  userId: number
  allowLocalhost?: boolean
}) {
  useEffect(() => {
    if (!appId || typeof window === "undefined" || window.__oneSignalBooted) return
    window.__oneSignalBooted = true

    window.OneSignalDeferred = window.OneSignalDeferred || []
    window.OneSignalDeferred.push(async (OneSignal: any) => {
      try {
        await OneSignal.init({
          appId,
          notifyButton: { enable: false },
          allowLocalhostAsSecureOrigin: allowLocalhost,
        })
      } catch (e) {
        console.warn("[onesignal] init failed — push notifications disabled:", (e as Error)?.message ?? e)
        return
      }

      const hasPermission = () =>
        typeof Notification !== "undefined" && Notification.permission === "granted"

      // Stale local state: permission granted but no token → opt out and back in.
      if (hasPermission()) {
        try {
          const sub = OneSignal.User?.PushSubscription
          if (sub && !sub.token && sub.optedIn) {
            await sub.optOut()
            await sub.optIn()
          }
        } catch {}
      }

      // The inbox already shows new messages live — no popup needed there.
      try {
        OneSignal.Notifications.addEventListener("foregroundWillDisplay", (event: any) => {
          if (window.location.pathname.includes("/inbox")) event.preventDefault()
        })
      } catch {}

      // Only login once a real (server-confirmed) push subscription exists;
      // login() with an empty token / "local-" id returns 400 from OneSignal.
      const osLogin = async () => {
        try {
          const sub = OneSignal.User?.PushSubscription
          const token = sub?.token
          const subId = sub?.id
          if (!token || (subId && String(subId).startsWith("local-"))) return
          await OneSignal.login(String(userId))
        } catch (e) {
          console.warn("[onesignal] login failed:", (e as Error)?.message ?? e)
        }
      }
      window.osLogin = osLogin

      if (hasPermission()) {
        if (OneSignal.User?.PushSubscription?.token) {
          void osLogin()
        } else {
          try {
            const handler = (e: any) => {
              const cur = e.current
              if (cur?.token && !(cur?.id && String(cur.id).startsWith("local-"))) {
                OneSignal.User.PushSubscription.removeEventListener("change", handler)
                void osLogin()
              }
            }
            OneSignal.User.PushSubscription.addEventListener("change", handler)
          } catch {}
        }
      }

      try {
        OneSignal.Notifications.addEventListener("permissionChange", (granted: boolean) => {
          // Give the service worker a moment to produce a token.
          if (granted) setTimeout(osLogin, 1000)
        })
      } catch {}
    })

    // SDK rejections must not pollute the console (app.blade.php parity).
    const onRejection = (ev: PromiseRejectionEvent) => {
      const stack = String(ev.reason?.stack ?? ev.reason ?? "")
      if (stack.includes("OneSignal") || stack.includes("onesignal")) ev.preventDefault()
    }
    window.addEventListener("unhandledrejection", onRejection)

    // useOneSignal.js: ask for permission once, after the SDK settled.
    const timer = setTimeout(async () => {
      if (typeof Notification === "undefined" || Notification.permission !== "default") return
      try {
        if (window.OneSignal?.Notifications?.requestPermission) {
          const granted = await window.OneSignal.Notifications.requestPermission()
          if (granted && window.osLogin) void window.osLogin()
        } else if (Array.isArray(window.OneSignalDeferred)) {
          window.OneSignalDeferred.push(async (OneSignal: any) => {
            const granted = await OneSignal.Notifications.requestPermission().catch(() => false)
            if (granted && window.osLogin) void window.osLogin()
          })
        }
      } catch {
        // SDK not ready — ignore.
      }
    }, 1500)

    return () => {
      clearTimeout(timer)
      window.removeEventListener("unhandledrejection", onRejection)
    }
  }, [appId, userId, allowLocalhost])

  if (!appId) return null
  return (
    <Script
      src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js"
      strategy="afterInteractive"
    />
  )
}

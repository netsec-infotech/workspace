"use client"

import { useCallback, useState } from "react"
import { AlertTriangle, Loader2 } from "lucide-react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import type { ChannelKey } from "./types"

/**
 * Meta Embedded Signup launcher — port of `loadFbSdk` / `waitForWabaSessionInfo`
 * / `EmbeddedSignupButton` in Laravel's Pages/Inbox/Setup.jsx.
 *
 * Loads the Facebook JS SDK on demand, runs `FB.login` with the Facebook Login
 * for Business `config_id`, and hands the authorization code to `onCode`. For
 * WhatsApp it also captures the `WA_EMBEDDED_SIGNUP` session-info postMessage,
 * which carries the WABA id + phone number id the user picked in the popup.
 */

const FB_SDK_VERSION = "v20.0"

interface FbAuthResponse {
  authResponse?: { code?: string } | null
  status?: string
}

interface FbSdk {
  init(opts: { appId: string; autoLogAppEvents: boolean; xfbml: boolean; version: string }): void
  login(cb: (response: FbAuthResponse) => void, opts: Record<string, unknown>): void
}

declare global {
  interface Window {
    FB?: FbSdk
    fbAsyncInit?: () => void
    __fbSdkReady?: boolean
    __fbSdkPromise?: Promise<void> | null
  }
}

export interface WabaSessionInfo {
  waba_id?: string | null
  phone_number_id?: string | null
  event?: string
  current_step?: string | null
}

class SignupCancelledError extends Error {
  wasCancelled = true
}

/**
 * Listens for the WA_EMBEDDED_SIGNUP postMessage Meta sends when
 * sessionInfoVersion:'3' is set. Resolves with { waba_id, phone_number_id }.
 */
function waitForWabaSessionInfo(timeout = 120_000): Promise<WabaSessionInfo> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      window.removeEventListener("message", onMessage)
      reject(new Error("Timed out waiting for WABA session info"))
    }, timeout)

    function onMessage(event: MessageEvent) {
      // Meta posts from www./web./business.facebook.com depending on the account,
      // so match any facebook.com host rather than a single hardcoded origin.
      if (!/^https:\/\/([a-z0-9-]+\.)*facebook\.com$/.test(event.origin)) return
      try {
        const parsed = typeof event.data === "string" ? JSON.parse(event.data) : event.data
        if (parsed?.type !== "WA_EMBEDDED_SIGNUP") return
        clearTimeout(timer)
        window.removeEventListener("message", onMessage)
        const data: WabaSessionInfo = parsed.data ?? {}
        if (data.event === "CANCEL" || data.event === "ERROR") {
          reject(new SignupCancelledError("Embedded signup was not completed"))
          return
        }
        resolve(data)
      } catch {
        /* not a JSON message from the signup flow */
      }
    }

    window.addEventListener("message", onMessage)
  })
}

function initFbSdk(appId: string): boolean {
  if (typeof window.FB === "undefined" || !appId) return false
  try {
    window.FB.init({ appId, autoLogAppEvents: true, xfbml: false, version: FB_SDK_VERSION })
    window.__fbSdkReady = true
    return true
  } catch {
    return false
  }
}

const BLOCKED_MSG =
  "Facebook SDK could not load. Disable ad blockers or privacy shields for this site, " +
  "or ask your administrator to allow https://connect.facebook.net in the Content-Security-Policy."

/**
 * Loads the Facebook JS SDK on demand and resolves when FB.init() is done.
 * Safe to call multiple times — returns immediately if the SDK is already ready.
 */
export function loadFbSdk(appId: string | null): Promise<void> {
  if (!appId) {
    return Promise.reject(
      new Error(
        "Meta App ID is not configured. Ask your administrator to set App ID in Admin → Integrations → Meta App."
      )
    )
  }

  if (window.__fbSdkReady && typeof window.FB !== "undefined") return Promise.resolve()
  if (typeof window.FB !== "undefined" && initFbSdk(appId)) return Promise.resolve()
  if (window.__fbSdkPromise) return window.__fbSdkPromise

  const promise = new Promise<void>((resolve, reject) => {
    let settled = false
    const handles: {
      poll?: ReturnType<typeof setInterval>
      timer?: ReturnType<typeof setTimeout>
    } = {}
    const settle = (fn: () => void) => {
      if (settled) return
      settled = true
      if (handles.poll) clearInterval(handles.poll)
      if (handles.timer) clearTimeout(handles.timer)
      fn()
    }

    const tryReady = () => {
      if (
        (window.__fbSdkReady && typeof window.FB !== "undefined") ||
        (typeof window.FB !== "undefined" && initFbSdk(appId))
      ) {
        settle(resolve)
      }
    }

    handles.poll = setInterval(tryReady, 100)

    const onScriptError = () => settle(() => reject(new Error(BLOCKED_MSG)))
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="connect.facebook.net"]'
    )

    if (existing) {
      existing.addEventListener("error", onScriptError, { once: true })
    } else {
      window.fbAsyncInit = () => {
        initFbSdk(appId)
        settle(resolve)
      }
      const script = document.createElement("script")
      script.src = "https://connect.facebook.net/en_US/sdk.js"
      script.async = true
      script.defer = true
      script.crossOrigin = "anonymous"
      script.onerror = onScriptError
      document.body.appendChild(script)
    }

    handles.timer = setTimeout(() => {
      settle(() =>
        reject(new Error(`Facebook SDK did not load within 15 seconds. ${BLOCKED_MSG}`))
      )
    }, 15_000)
  })

  window.__fbSdkPromise = promise
  promise.catch(() => {
    window.__fbSdkPromise = null
  })
  return promise
}

const EXTRAS: Record<ChannelKey, Record<string, unknown>> = {
  whatsapp: { setup: {}, featureType: "", sessionInfoVersion: "3" },
  instagram: { feature_type: "instagram_management" },
  messenger: { feature_type: "messenger_chat" },
}

const COLORS: Record<ChannelKey, string> = {
  whatsapp: "bg-[#25D366] text-white hover:bg-[#1ebe5d]",
  messenger: "bg-[#0866FF] text-white hover:bg-[#0759e0]",
  instagram:
    "bg-gradient-to-r from-pink-500 to-purple-600 text-white hover:from-pink-600 hover:to-purple-700",
}

export function EmbeddedSignupButton({
  configId,
  appId,
  channel,
  label,
  disabled,
  onCode,
}: {
  configId: string | null
  appId: string | null
  channel: ChannelKey
  label: string
  disabled?: boolean
  /** WhatsApp passes the session-info ids; Instagram / Messenger only the code. */
  onCode: (code: string, wabaId: string | null, phoneNumberId: string | null) => void
}) {
  const { t } = useTranslation()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const launch = useCallback(async () => {
    setError(null)
    const CANCELLED = t("inbox.authorization_cancelled")

    if (!configId) {
      setError(t("inbox.embedded_signup_not_configured"))
      return
    }

    setLoading(true)
    try {
      await loadFbSdk(appId)
    } catch (e) {
      setLoading(false)
      setError((e as Error)?.message ?? t("inbox.could_not_load_fb_sdk"))
      return
    }

    const isWhatsapp = channel === "whatsapp"
    const sessionInfo: Promise<WabaSessionInfo | null> = isWhatsapp
      ? waitForWabaSessionInfo()
      : Promise.resolve(null)
    // A rejection is handled below once FB.login returns; never leave it unhandled.
    sessionInfo.catch(() => {})

    window.FB!.login(
      (response) => {
        const code = response.authResponse?.code
        if (!code) {
          setLoading(false)
          if (response.status !== "connected") setError(CANCELLED)
          return
        }
        if (!isWhatsapp) {
          setLoading(false)
          onCode(code, null, null)
          return
        }
        sessionInfo
          .then((info) => {
            setLoading(false)
            onCode(code, info?.waba_id ?? null, info?.phone_number_id ?? null)
          })
          .catch((e) => {
            setLoading(false)
            // A cancelled flow is not the same failure as a missing session_info
            // payload — report it as a cancellation instead.
            if (e instanceof SignupCancelledError) {
              setError(CANCELLED)
              return
            }
            onCode(code, null, null)
          })
      },
      {
        config_id: configId,
        response_type: "code",
        override_default_response_type: true,
        extras: EXTRAS[channel],
      }
    )
  }, [appId, channel, configId, onCode, t])

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={launch}
        disabled={loading || disabled}
        className={cn(
          "flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold shadow-sm transition disabled:opacity-60",
          COLORS[channel]
        )}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
            <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
          </svg>
        )}
        {loading ? t("inbox.opening_meta") : label}
      </button>
      {error && (
        <p className="flex items-start gap-1.5 text-xs text-red-700 dark:text-red-400">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
        </p>
      )}
    </div>
  )
}

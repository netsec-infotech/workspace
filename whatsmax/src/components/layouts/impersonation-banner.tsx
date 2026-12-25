"use client"

import { useState } from "react"
import { signIn } from "next-auth/react"
import { toast } from "sonner"
import { ShieldAlert } from "lucide-react"
import { useTranslation } from "react-i18next"

/**
 * Shown across the client app while an admin is impersonating — mirrors the
 * amber bar in Laravel's ClientLayout.jsx. "Return to admin" calls
 * POST /api/admin/impersonation/stop and exchanges the one-time token it
 * returns for the admin's own session again.
 */
export function ImpersonationBanner({ clientName }: { clientName: string }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)

  async function returnToAdmin() {
    setBusy(true)
    try {
      const res = await fetch("/api/admin/impersonation/stop", { method: "POST" })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(body?.message || t("impersonation.return_failed"))
        return
      }
      if (body?.token) {
        const result = await signIn("admin", { token: body.token, redirect: false })
        if (!result || result.error) {
          toast.error(t("impersonation.session_restore_failed"))
          // Full reload, not router.push: the impersonation cookie was just swapped
          // back, so every cached RSC payload for the impersonated user is stale.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.href = "/login"
          return
        }
      }
      window.location.href = body?.redirect || "/admin"
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      role="status"
      className="flex items-center justify-between gap-4 bg-amber-500 px-4 py-2 text-sm font-medium text-white"
    >
      <span className="flex min-w-0 items-center gap-2">
        <ShieldAlert className="size-4 shrink-0" />
        <span className="truncate">{t("impersonation.impersonating", { name: clientName })}</span>
      </span>
      <button
        type="button"
        onClick={returnToAdmin}
        disabled={busy}
        className="shrink-0 rounded-md bg-white/20 px-3 py-1.5 font-medium transition hover:bg-white/30 disabled:opacity-60"
      >
        {busy ? t("impersonation.returning") : t("impersonation.return_to_admin")}
      </button>
    </div>
  )
}

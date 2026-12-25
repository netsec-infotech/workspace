"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { signOut } from "next-auth/react"
import { toast } from "sonner"
import { Trans, useTranslation } from "react-i18next"
import { CheckCircle2, Loader2, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"

type State = "verifying" | "success" | "error"

export function VerifyEmailClient({ token }: { token: string | null }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [state, setState] = useState<State>(token ? "verifying" : "error")
  // A server-supplied message wins; otherwise the state picks the translated line.
  const [serverMessage, setServerMessage] = useState<string | null>(null)
  const ran = useRef(false)

  useEffect(() => {
    if (!token || ran.current) return
    ran.current = true
    ;(async () => {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      })
      const body = await res.json().catch(() => ({}))
      setServerMessage(body?.message || null)
      if (res.ok) {
        setState("success")
        setTimeout(() => router.push("/app"), 1800)
      } else {
        setState("error")
      }
    })()
  }, [token, router])

  const message =
    serverMessage ??
    (state === "verifying"
      ? t("auth.verifying_email")
      : state === "success"
        ? t("auth.email_verified")
        : token
          ? t("auth.email_verify_failed")
          : t("auth.verification_token_missing"))

  return (
    <div className="flex flex-col items-center gap-4 py-4 text-center">
      {state === "verifying" && <Loader2 className="text-muted-foreground h-10 w-10 animate-spin" />}
      {state === "success" && <CheckCircle2 className="h-10 w-10 text-green-700 dark:text-green-400" />}
      {state === "error" && <XCircle className="text-destructive h-10 w-10" />}
      <p className="text-sm">{message}</p>
      {state === "success" && (
        <Button onClick={() => router.push("/app")} className="w-full">
          {t("auth.continue_to_dashboard")}
        </Button>
      )}
      {state === "error" && (
        <ResendButton />
      )}
    </div>
  )
}

/**
 * The "verify your email" notice (EmailVerificationPromptController /
 * Auth/VerifyEmail.jsx) shown to a signed-in but unverified user, including
 * right after changing the address in the profile.
 */
export function VerifyEmailNotice({ email }: { email: string }) {
  const { t } = useTranslation()
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
        <Trans
          i18nKey="auth.email_not_verified"
          values={{ email }}
          components={{ b: <span className="font-medium" /> }}
        />{" "}
        {t("auth.resend_hint")}
      </div>
      <ResendButton />
      <div className="text-muted-foreground flex items-center justify-end text-sm">
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="hover:text-foreground"
        >
          {t("nav.sign_out")}
        </button>
      </div>
    </div>
  )
}

function ResendButton() {
  const { t } = useTranslation()
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)

  async function resend() {
    setLoading(true)
    const res = await fetch("/api/auth/resend-verification", { method: "POST" })
    const body = await res.json().catch(() => ({}))
    setLoading(false)
    if (res.ok) {
      setSent(true)
      return
    }
    toast.error(
      res.status === 429
        ? t("auth.too_many_requests")
        : body?.message || t("auth.verification_send_failed")
    )
  }

  if (sent) {
    return <p className="text-muted-foreground text-xs">{t("auth.verification_resent")}</p>
  }

  return (
    <Button variant="outline" onClick={resend} disabled={loading} className="w-full">
      {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
      {loading ? t("auth.sending") : t("auth.resend_verification")}
    </Button>
  )
}

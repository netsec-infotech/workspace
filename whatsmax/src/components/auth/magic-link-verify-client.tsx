"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { signIn } from "next-auth/react"
import { useTranslation } from "react-i18next"
import { Loader2, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { TWO_FACTOR_REQUIRED, TokenTwoFactorPrompt } from "@/components/auth/token-two-factor-prompt"

/**
 * Consumes a magic-link token (MagicLinkController::verify): exchanges it for a
 * session through the `web` credentials provider's one-time-token path, which
 * validates expiry + single use and signs in with remember = true.
 *
 * When the account has two-factor enabled the provider answers
 * `two-factor-required` and leaves the token unused, so we ask for the code and
 * retry with the same token.
 */
export function MagicLinkVerifyClient({ token }: { token: string }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [error, setError] = useState(false)
  const [needsCode, setNeedsCode] = useState(false)
  const [codeError, setCodeError] = useState<string | null>(null)
  const ran = useRef(false)

  const attempt = useCallback(
    async (code?: string) => {
      const res = await signIn("web", { token, redirect: false, ...(code ? { code } : {}) })
      if (res?.code === TWO_FACTOR_REQUIRED) {
        setNeedsCode(true)
        return
      }
      if (!res || res.error) {
        if (code) setCodeError(t("auth.invalid_code"))
        else setError(true)
        return
      }
      router.push("/app")
      router.refresh()
    },
    [token, router, t]
  )

  useEffect(() => {
    if (ran.current) return
    ran.current = true
    void attempt()
  }, [attempt])

  if (error) {
    return (
      <div className="flex flex-col items-center gap-4 py-4 text-center">
        <XCircle className="text-destructive h-10 w-10" />
        <p className="text-sm">{t("auth.magic_link_invalid")}</p>
        <Button asChild variant="outline" className="w-full">
          <Link href="/magic-link">{t("auth.magic_link_request_new")}</Link>
        </Button>
      </div>
    )
  }

  if (needsCode) {
    return (
      <TokenTwoFactorPrompt
        error={codeError}
        onSubmit={async (code) => {
          setCodeError(null)
          await attempt(code)
        }}
      />
    )
  }

  return (
    <div className="text-muted-foreground flex items-center justify-center gap-2 py-6 text-sm">
      <Loader2 className="h-4 w-4 animate-spin" />
      {t("auth.signing_in")}
    </div>
  )
}

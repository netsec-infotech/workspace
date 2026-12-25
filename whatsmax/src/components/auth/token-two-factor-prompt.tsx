"use client"

import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Loader2, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/**
 * Second-factor step for the one-time-token sign-ins (magic link, social
 * sign-in, invitation).
 *
 * The credentials provider refuses a token belonging to a 2FA-enabled account
 * unless a code comes with it, and answers `two-factor-required` instead. The
 * token is *not* consumed in that case, so the user can enter their code here
 * and the caller retries the same token with `{ token, code }`.
 */
export const TWO_FACTOR_REQUIRED = "two-factor-required"

export function TokenTwoFactorPrompt({
  onSubmit,
  error,
}: {
  /** Retry the sign-in with this code. Rejects/returns false to keep the form open. */
  onSubmit: (code: string) => Promise<void> | void
  error?: string | null
}) {
  const { t } = useTranslation()
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!code.trim() || busy) return
    setBusy(true)
    try {
      await onSubmit(code.trim())
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 py-2">
      <div className="flex flex-col items-center gap-2 text-center">
        <ShieldCheck className="text-primary h-8 w-8" />
        <p className="text-sm font-medium">{t("auth.two_factor_title")}</p>
        <p className="text-muted-foreground text-sm">{t("auth.two_factor_subtitle")}</p>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="token-2fa-code">{t("auth.enter_code")}</Label>
        <Input
          id="token-2fa-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          inputMode="text"
          autoComplete="one-time-code"
          autoFocus
          placeholder="123456"
        />
      </div>

      {error && <p className="text-destructive text-sm">{error}</p>}

      <Button type="submit" className="w-full" disabled={busy || !code.trim()}>
        {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {t("auth.verify")}
      </Button>
    </form>
  )
}

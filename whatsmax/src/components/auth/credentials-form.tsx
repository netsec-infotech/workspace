"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { getSession, signIn } from "next-auth/react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Loader2, ShieldCheck } from "lucide-react"
import { TWO_FACTOR_REQUIRED } from "@/components/auth/token-two-factor-prompt"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { PasswordInput } from "@/components/auth/password-input"
import { safeCallbackUrl } from "@/components/auth/safe-callback-url"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"

type T = (key: string, vars?: Record<string, unknown>) => string

const makeSchema = (t: T) =>
  z.object({
    email: z.string().email(t("auth.error_invalid_email")),
    password: z.string().min(1, t("auth.error_password_required")),
    remember: z.boolean(),
  })
type Values = z.infer<ReturnType<typeof makeSchema>>

/** Human message for a failed sign-in (`code` comes from src/lib/auth.ts). */
function signInError(t: T, code: string | undefined, twoFactor: boolean): string {
  if (code?.startsWith("throttled-")) {
    const seconds = Number(code.slice("throttled-".length)) || 60
    const minutes = Math.ceil(seconds / 60)
    // trans('auth.throttle')
    const base = t("auth.throttle", { seconds })
    return minutes > 1 ? `${base} ${t("auth.throttle_minutes", { minutes })}` : base
  }
  if (code === "inactive") return t("auth.account_inactive")
  return twoFactor ? t("auth.invalid_code") : t("auth.invalid_credentials")
}

const OAUTH_ERROR_KEYS: Record<string, string> = {
  unsupported_provider: "auth.oauth_unsupported_provider",
  provider_not_configured: "auth.oauth_provider_not_configured",
  invalid_state: "auth.oauth_invalid_state",
  social_login_failed: "auth.oauth_social_login_failed",
  no_email_from_provider: "auth.oauth_no_email_from_provider",
  registration_disabled: "auth.oauth_registration_disabled",
}

export function CredentialsForm({
  provider,
  redirectTo,
  forgotHref,
}: {
  provider: "web" | "admin"
  redirectTo: string
  /** Shown beside the password label. The admin guard has no reset flow. */
  forgotHref?: string
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const params = useSearchParams()
  const [loading, setLoading] = useState(false)
  const [step, setStep] = useState<"credentials" | "twofactor">("credentials")
  const [code, setCode] = useState("")
  // Derive the OAuth-completion loading state during render so we never call
  // setState synchronously inside the effect (react-compiler set-state-in-effect).
  const [oauthLoading, setOauthLoading] = useState(
    () => provider === "web" && !!params.get("oauth")
  )
  // Credentials captured for the 2FA step. Kept in state (not a ref) so the
  // submit handler passed to form.handleSubmit() never mutates a ref during
  // render (react-compiler refs rule).
  const [pendingCreds, setPendingCreds] = useState<Values | null>(null)
  // One-time OAuth token waiting on a second factor (see the `oauth` effect).
  const [pendingToken, setPendingToken] = useState<string | null>(null)
  const oauthRan = useRef(false)

  const schema = useMemo(() => makeSchema(t), [t])
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "", remember: false },
  })

  // Surface OAuth/callback errors and complete OAuth logins (magic-link token).
  useEffect(() => {
    const err = params.get("error")
    if (err && OAUTH_ERROR_KEYS[err]) toast.error(t(OAUTH_ERROR_KEYS[err]))

    const oauthToken = params.get("oauth")
    if (provider === "web" && oauthToken && !oauthRan.current) {
      oauthRan.current = true
      signIn("web", { token: oauthToken, redirect: false }).then((res) => {
        // 2FA account: the token is still unused, so collect the code and retry.
        if (res?.code === TWO_FACTOR_REQUIRED) {
          setOauthLoading(false)
          setPendingToken(oauthToken)
          setStep("twofactor")
          return
        }
        if (!res || res.error) {
          setOauthLoading(false)
          toast.error(t("auth.social_signin_incomplete"))
          return
        }
        router.push(safeCallbackUrl(params.get("callbackUrl"), redirectTo))
        router.refresh()
      })
    }
  }, [params, provider, redirectTo, router, t])

  /**
   * Where to go after a successful sign-in. /login is the unified page
   * (AuthenticatedSessionController::store): admin credentials land in the
   * admin panel, and only an intended URL inside /admin is honoured for them.
   */
  async function destination(): Promise<string> {
    const requested = safeCallbackUrl(params.get("callbackUrl"), "")
    const session = await getSession().catch(() => null)
    if (session?.user?.guard === "admin") {
      return requested.startsWith("/admin") ? requested : "/admin"
    }
    return requested && !requested.startsWith("/admin") ? requested : redirectTo
  }

  async function completeSignIn(values: Values | null, twoFactorCode?: string) {
    // Either a password sign-in awaiting its second factor, or a one-time
    // token (magic link / social) whose account has 2FA enabled.
    const res = values
      ? await signIn(provider, {
          email: values.email,
          password: values.password,
          remember: values.remember ? "true" : "false",
          ...(twoFactorCode ? { code: twoFactorCode } : {}),
          redirect: false,
        })
      : await signIn("web", {
          token: pendingToken ?? "",
          ...(twoFactorCode ? { code: twoFactorCode } : {}),
          redirect: false,
        })
    if (!res || res.error) {
      setLoading(false)
      toast.error(signInError(t, res?.code, step === "twofactor"))
      return
    }
    const target = await destination()
    setLoading(false)
    router.push(target)
    router.refresh()
  }

  async function onSubmit(values: Values) {
    setLoading(true)

    // Admin guard has no 2FA challenge — sign in directly.
    if (provider === "admin") {
      await completeSignIn(values)
      return
    }

    // Pre-flight: does this account require a second factor?
    try {
      const res = await fetch("/api/auth/two-factor-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      })
      const body = await res.json().catch(() => ({}))
      if (res.status === 429) {
        setLoading(false)
        toast.error(signInError(t, `throttled-${body?.retry_after ?? 60}`, false))
        return
      }
      if (body?.requiresTwoFactor) {
        setPendingCreds(values)
        setStep("twofactor")
        setLoading(false)
        return
      }
    } catch {
      /* fall through to a normal sign-in attempt */
    }

    await completeSignIn(values)
  }

  async function onVerify(e: React.FormEvent) {
    e.preventDefault()
    if (!pendingCreds && !pendingToken) {
      setStep("credentials")
      return
    }
    if (!code.trim()) {
      toast.error(t("auth.enter_code"))
      return
    }
    setLoading(true)
    await completeSignIn(pendingCreds, code.trim())
  }

  if (oauthLoading) {
    return (
      <div className="text-muted-foreground flex items-center justify-center gap-2 py-6 text-sm">
        <Loader2 className="h-4 w-4 animate-spin" />
        {t("auth.completing_signin")}
      </div>
    )
  }

  if (step === "twofactor") {
    return (
      <form onSubmit={onVerify} className="space-y-4">
        <div className="flex items-center gap-3 text-sm font-medium">
          <span className="bg-accent text-accent-foreground flex h-9 w-9 items-center justify-center rounded-lg">
            <ShieldCheck className="h-4 w-4" />
          </span>
          {t("auth.two_factor_title")}
        </div>
        <p className="text-muted-foreground text-sm">{t("auth.two_factor_subtitle")}</p>
        <Input
          autoFocus
          inputMode="text"
          autoComplete="one-time-code"
          placeholder="123456"
          className="text-center font-mono tracking-[0.3em]"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <Button type="submit" className="w-full" disabled={loading}>
          {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {t("auth.verify")}
        </Button>
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground w-full text-center text-sm"
          onClick={() => {
            setStep("credentials")
            setCode("")
          }}
        >
          {t("common.back")}
        </button>
      </form>
    )
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("auth.email")}</FormLabel>
              <FormControl>
                <Input type="email" autoComplete="email" placeholder="you@example.com" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <div className="flex items-center justify-between">
                <FormLabel>{t("auth.password")}</FormLabel>
                {forgotHref && (
                  <Link
                    href={forgotHref}
                    className="text-muted-foreground hover:text-foreground text-sm transition-colors"
                  >
                    {t("auth.forgot_password")}
                  </Link>
                )}
              </div>
              <FormControl>
                <PasswordInput autoComplete="current-password" placeholder="••••••••" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="remember"
          render={({ field }) => (
            <FormItem className="flex flex-row items-center gap-2 space-y-0">
              <FormControl>
                <Checkbox
                  id="remember"
                  checked={field.value}
                  onCheckedChange={(v) => field.onChange(v === true)}
                />
              </FormControl>
              <FormLabel htmlFor="remember" className="cursor-pointer font-normal">
                {t("auth.remember_me")}
              </FormLabel>
            </FormItem>
          )}
        />
        <Button type="submit" className="w-full" disabled={loading}>
          {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {t("auth.log_in")}
        </Button>
      </form>
    </Form>
  )
}

"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { getSession, signIn } from "next-auth/react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Loader2, ShieldCheck, User } from "lucide-react"

export interface DemoAccount {
  role: "admin" | "client"
  email: string
  password: string
}

/**
 * Demo-mode one-click sign-in cards (Login.jsx DemoAccountRow). Rendered only
 * when APP_DEMO_MODE is on and the seeded credentials verify; each card posts
 * them through the unified `web` provider, which tries the admin table first
 * and so routes an administrator to the admin panel by itself.
 */
export function DemoLoginCards({ accounts }: { accounts: DemoAccount[] }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [pending, setPending] = useState<string | null>(null)

  async function login(account: DemoAccount) {
    setPending(account.role)
    const res = await signIn("web", {
      email: account.email,
      password: account.password,
      remember: "false",
      redirect: false,
    })
    if (!res || res.error) {
      setPending(null)
      toast.error(t("auth.demo_signin_failed"))
      return
    }
    const session = await getSession().catch(() => null)
    router.push(session?.user?.guard === "admin" ? "/admin" : "/app")
    router.refresh()
  }

  return (
    <div className="space-y-3">
      <div>
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          {t("auth.demo_mode_title")}
        </p>
        <p className="text-muted-foreground mt-1 text-sm">{t("auth.demo_mode_subtitle")}</p>
      </div>
      <div className="grid gap-2">
        {accounts.map((account) => (
          <button
            key={`${account.role}:${account.email}`}
            type="button"
            onClick={() => login(account)}
            disabled={pending !== null}
            data-demo-login={account.role}
            className="border-input bg-card hover:bg-accent hover:text-accent-foreground flex w-full items-center gap-3 rounded-md border px-4 py-3 text-left text-sm shadow-xs transition-colors disabled:opacity-60"
          >
            <span className="bg-muted text-muted-foreground flex h-8 w-8 shrink-0 items-center justify-center rounded-md">
              {account.role === "admin" ? <ShieldCheck className="h-4 w-4" /> : <User className="h-4 w-4" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">
                {account.role === "admin" ? t("auth.demo_role_admin") : t("auth.demo_role_client")}
              </span>
              <span className="text-muted-foreground block truncate text-xs">{account.email}</span>
            </span>
            {pending === account.role ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <span className="text-muted-foreground text-xs">{t("auth.demo_one_click_login")}</span>
            )}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-3 pt-1">
        <span className="bg-border h-px flex-1" />
        <span className="text-muted-foreground text-xs">{t("auth.demo_or_sign_in_manually")}</span>
        <span className="bg-border h-px flex-1" />
      </div>
    </div>
  )
}

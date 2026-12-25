import Link from "next/link"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { AuthPanel } from "@/components/auth/auth-panel"
import { CredentialsForm } from "@/components/auth/credentials-form"
import { SocialButtons } from "@/components/auth/social-buttons"
import { DemoLoginCards, type DemoAccount } from "@/components/auth/demo-login-cards"
import { FirebaseGoogleButton, type FirebasePublicConfig } from "@/components/auth/firebase-google-button"
import { getCurrentAdmin, getCurrentUser } from "@/lib/session"
import bcrypt from "bcryptjs"
import { env } from "@/lib/env"
import { prisma } from "@/lib/db"
import { getT } from "@/lib/t"
import { enabledProviders } from "@/app/api/auth/oauth/providers"
import { magicLinkEnabled } from "@/app/api/auth/magic-link/_settings"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("auth.log_in") }
}
export const dynamic = "force-dynamic"

/** HandleInertiaRequests::firebasePublicConfig — the public half of the Firebase settings. */
async function firebasePublicConfig(): Promise<FirebasePublicConfig> {
  const empty = { enabled: false, apiKey: "", authDomain: "", projectId: "", appId: "" }
  try {
    const rows = await prisma.systemSetting.findMany({
      where: { key: { in: ["firebase_enabled", "firebase_api_key", "firebase_auth_domain", "firebase_project_id", "firebase_app_id"] } },
      select: { key: true, value: true },
    })
    const get = (k: string) => rows.find((r) => r.key === k)?.value?.trim() ?? ""
    return {
      enabled: get("firebase_enabled") === "true",
      apiKey: get("firebase_api_key"),
      authDomain: get("firebase_auth_domain"),
      projectId: get("firebase_project_id"),
      appId: get("firebase_app_id"),
    }
  } catch {
    return empty
  }
}

/** Does this seeded demo account exist, and does the advertised password still work? */
async function demoAccountWorks(account: DemoAccount): Promise<boolean> {
  try {
    if (account.role === "admin") {
      const admin = await prisma.adminUser.findUnique({
        where: { email: account.email },
        select: { password: true, status: true },
      })
      if (!admin || admin.status !== "ACTIVE") return false
      return bcrypt.compare(account.password, admin.password)
    }
    const user = await prisma.user.findUnique({
      where: { email: account.email },
      select: { password: true, status: true },
    })
    if (!user || user.status !== "active") return false
    return bcrypt.compare(account.password, user.password)
  } catch {
    return false
  }
}

/**
 * AuthenticatedSessionController::create `demo` — seeded credentials for the
 * one-click cards. Each candidate is verified against the database first, so a
 * demo deployment whose seed differs shows only the cards that actually sign in
 * (a card that always failed is worse than no card).
 */
async function demoAccounts(): Promise<DemoAccount[]> {
  if (!env.demoMode) return []
  const candidates: DemoAccount[] = [
    {
      role: "client",
      email: process.env.CLIENT_SEED_EMAIL || "client@spagreen.net",
      password: process.env.CLIENT_SEED_PASSWORD || "12345678",
    },
    {
      role: "admin",
      email: process.env.ADMIN_SEED_EMAIL || "admin@spagreen.net",
      password: process.env.ADMIN_SEED_PASSWORD || "12345678",
    },
  ]
  const usable = await Promise.all(candidates.map((a) => demoAccountWorks(a)))
  return candidates.filter((_, i) => usable[i])
}

export default async function LoginPage() {
  // The single sign-in page for both guards: the `web` provider tries the admin
  // table first, so administrators and clients use this one form (/admin/login
  // is a permanent redirect here). An authenticated admin goes straight to the
  // panel, a signed-in client to the dashboard (`guest` middleware + the admin
  // check in AuthenticatedSessionController::create). Both helpers validate the
  // session (status, revocation), so a revoked JWT sees the form, not a loop.
  if (await getCurrentAdmin()) redirect("/admin")
  if (await getCurrentUser()) redirect("/app")

  const [providers, firebase, magicLink, demo, { t }] = await Promise.all([
    enabledProviders().catch(() => []),
    firebasePublicConfig(),
    magicLinkEnabled(),
    demoAccounts(),
    getT(),
  ])

  return (
    <AuthPanel title={t("auth.log_in")} description={t("auth.login_subtitle")}>
      {demo.length > 0 && <DemoLoginCards accounts={demo} />}
      <Suspense>
        <CredentialsForm provider="web" redirectTo="/app" forgotHref="/forgot-password" />
      </Suspense>
      {magicLink && (
        <div className="text-muted-foreground text-center text-sm">
          <Link href="/magic-link" className="hover:text-foreground">
            {t("auth.magic_link")}
          </Link>
        </div>
      )}
      {(providers.length > 0 || firebase.enabled) && (
        <Suspense>
          <div className="space-y-2">
            <SocialButtons providers={providers} />
            {firebase.enabled && <FirebaseGoogleButton config={firebase} />}
          </div>
        </Suspense>
      )}
      <div className="text-muted-foreground text-center text-sm">
        {t("auth.no_account")}{" "}
        <Link href="/register" className="text-foreground font-medium hover:underline">
          {t("auth.register")}
        </Link>
      </div>
    </AuthPanel>
  )
}

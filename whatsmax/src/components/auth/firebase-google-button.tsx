"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { signIn } from "next-auth/react"
import { toast } from "sonner"
import {
  TWO_FACTOR_REQUIRED,
  TokenTwoFactorPrompt,
} from "@/components/auth/token-two-factor-prompt"
import { useTranslation } from "react-i18next"

export interface FirebasePublicConfig {
  enabled: boolean
  apiKey: string
  authDomain: string
  projectId: string
  appId: string
}

const SDK_VERSION = "10.14.1"
const SDK_BASE = `https://www.gstatic.com/firebasejs/${SDK_VERSION}`

// Minimal typings for the pieces of the Firebase SDK used here.
interface FirebaseApp {
  name: string
}
interface FirebaseAppModule {
  getApps(): FirebaseApp[]
  initializeApp(config: Record<string, string>): FirebaseApp
}
interface FirebaseAuthModule {
  getAuth(app: FirebaseApp): unknown
  GoogleAuthProvider: new () => unknown
  signInWithPopup(auth: unknown, provider: unknown): Promise<{ user: { getIdToken(): Promise<string> } }>
}

/**
 * Sign in with Google through Firebase (Login.jsx FirebaseGoogleButton +
 * resources/js/lib/firebase.js). The Firebase SDK is not a project dependency,
 * so it is loaded on demand from Google's CDN (allowed by the CSP in
 * next.config.ts) only when an admin has enabled Firebase login. The ID token is
 * exchanged at POST /api/auth/firebase for a one-time sign-in token.
 */
export function FirebaseGoogleButton({ config }: { config: FirebasePublicConfig }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  // Set when the signed-in account needs a second factor before the session is issued.
  const [pendingToken, setPendingToken] = useState<string | null>(null)
  const [codeError, setCodeError] = useState<string | null>(null)

  if (!config.enabled || !config.apiKey) return null

  async function handleClick() {
    setLoading(true)
    try {
      const [appMod, authMod] = (await Promise.all([
        import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${SDK_BASE}/firebase-app.js`),
        import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${SDK_BASE}/firebase-auth.js`),
      ])) as [FirebaseAppModule, FirebaseAuthModule]

      const app =
        appMod.getApps()[0] ??
        appMod.initializeApp({
          apiKey: config.apiKey,
          authDomain: config.authDomain,
          projectId: config.projectId,
          appId: config.appId,
        })
      const auth = authMod.getAuth(app)
      const result = await authMod.signInWithPopup(auth, new authMod.GoogleAuthProvider())
      const idToken = await result.user.getIdToken()

      const res = await fetch("/api/auth/firebase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id_token: idToken }),
      })
      const body = (await res.json().catch(() => ({}))) as { token?: string; message?: string }
      if (!res.ok || !body.token) {
        toast.error(body.message || t("auth.login_failed"))
        return
      }
      const signed = await signIn("web", { token: body.token, redirect: false })
      // 2FA account: the token survives, so collect the code and retry with it.
      if (signed?.code === TWO_FACTOR_REQUIRED) {
        setPendingToken(body.token)
        return
      }
      if (!signed || signed.error) {
        toast.error(t("auth.login_failed"))
        return
      }
      router.push("/app")
      router.refresh()
    } catch (err) {
      if ((err as { code?: string })?.code !== "auth/popup-closed-by-user") {
        toast.error(t("auth.google_signin_failed"))
      }
    } finally {
      setLoading(false)
    }
  }

  if (pendingToken) {
    return (
      <TokenTwoFactorPrompt
        error={codeError}
        onSubmit={async (code) => {
          setCodeError(null)
          const signed = await signIn("web", { token: pendingToken, code, redirect: false })
          if (!signed || signed.error) {
            setCodeError(t("auth.invalid_code"))
            return
          }
          router.push("/app")
          router.refresh()
        }}
      />
    )
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={loading}
      data-auth-firebase
      className="border-input bg-card hover:bg-accent hover:text-accent-foreground inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border px-4 text-sm font-medium shadow-xs transition-colors disabled:opacity-60"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
        <path fill="#4285F4" d="M23.06 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h6.2a5.3 5.3 0 0 1-2.3 3.48v2.9h3.72c2.18-2 3.44-4.96 3.44-8.39Z" />
        <path fill="#34A853" d="M12 24c3.12 0 5.74-1.03 7.65-2.8l-3.73-2.9c-1.03.7-2.36 1.1-3.92 1.1-3.01 0-5.57-2.03-6.48-4.77H1.66v2.99A11.99 11.99 0 0 0 12 24Z" />
        <path fill="#FBBC05" d="M5.52 14.63a7.2 7.2 0 0 1 0-4.6V7.04H1.66a12 12 0 0 0 0 10.58l3.86-2.99Z" />
        <path fill="#EA4335" d="M12 4.75c1.7 0 3.22.58 4.42 1.72l3.3-3.3C17.73 1.2 15.12 0 12 0 7.3 0 3.25 2.69 1.66 6.62l3.86 2.99C6.43 6.78 8.99 4.75 12 4.75Z" />
      </svg>
      {loading ? t("auth.signing_in") : t("auth.continue_with_google")}
    </button>
  )
}

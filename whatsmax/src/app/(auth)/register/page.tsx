import Link from "next/link"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { AuthPanel } from "@/components/auth/auth-panel"
import { RegisterForm } from "@/components/auth/register-form"
import { SocialButtons } from "@/components/auth/social-buttons"
import { getSession } from "@/lib/session"
import { getT } from "@/lib/t"
import { enabledProviders } from "@/app/api/auth/oauth/providers"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("auth.register") }
}

export default async function RegisterPage() {
  const session = await getSession()
  if (session?.user?.guard === "web") redirect("/app")

  const [providers, { t }] = await Promise.all([enabledProviders().catch(() => []), getT()])

  return (
    <AuthPanel title={t("auth.register")} description={t("auth.register_subtitle")}>
      <Suspense>
        <RegisterForm />
      </Suspense>
      {providers.length > 0 && (
        <Suspense>
          <SocialButtons providers={providers} />
        </Suspense>
      )}
      <div className="text-muted-foreground text-center text-sm">
        {t("auth.already_registered")}{" "}
        <Link href="/login" className="text-foreground hover:underline">
          {t("auth.log_in")}
        </Link>
      </div>
    </AuthPanel>
  )
}

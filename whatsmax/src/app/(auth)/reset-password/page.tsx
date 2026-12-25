import Link from "next/link"
import { redirect } from "next/navigation"
import { AuthPanel } from "@/components/auth/auth-panel"
import { ResetPasswordForm } from "@/components/auth/reset-password-form"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("auth.reset_password") }
}

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; email?: string }>
}) {
  const { token, email } = await searchParams
  if (!token || !email) redirect("/forgot-password")
  const { t } = await getT()

  return (
    <AuthPanel title={t("auth.reset_password")} description={t("auth.reset_password_subtitle")}>
      <ResetPasswordForm token={token} email={email} />
      <div className="text-muted-foreground text-center text-sm">
        <Link href="/login" className="hover:text-foreground">
          {t("auth.back_to_login")}
        </Link>
      </div>
    </AuthPanel>
  )
}

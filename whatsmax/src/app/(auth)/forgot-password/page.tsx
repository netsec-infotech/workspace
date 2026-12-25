import Link from "next/link"
import { AuthPanel } from "@/components/auth/auth-panel"
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("auth.forgot_password_title") }
}

export default async function ForgotPasswordPage() {
  const { t } = await getT()
  return (
    <AuthPanel title={t("auth.forgot_password_title")} description={t("auth.forgot_password_intro")}>
      <ForgotPasswordForm />
      <div className="text-muted-foreground text-center text-sm">
        <Link href="/login" className="hover:text-foreground">
          {t("auth.back_to_login")}
        </Link>
      </div>
    </AuthPanel>
  )
}

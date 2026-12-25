import { redirect } from "next/navigation"
import { AuthPanel } from "@/components/auth/auth-panel"
import { VerifyEmailClient, VerifyEmailNotice } from "@/components/auth/verify-email-client"
import { getCurrentUser, needsEmailVerification } from "@/lib/session"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("auth.verify_email_title") }
}
export const dynamic = "force-dynamic"

/**
 * GET /verify-email — with a token, VerifyEmailController (consume the signed
 * link); without one, EmailVerificationPromptController (the notice the
 * `verified` gate redirects an unverified user to, with a resend button).
 */
export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>
}) {
  const { token } = await searchParams
  const { t } = await getT()

  if (token) {
    return (
      <AuthPanel title={t("auth.verify_email_title")} description={t("auth.confirming_email")}>
        <VerifyEmailClient token={token} />
      </AuthPanel>
    )
  }

  const user = await getCurrentUser()
  if (!user) redirect("/login")
  if (!(await needsEmailVerification(user))) redirect("/app")

  return (
    <AuthPanel title={t("auth.verify_email_title")} description={t("auth.verify_email_intro")}>
      <VerifyEmailNotice email={user.email} />
    </AuthPanel>
  )
}

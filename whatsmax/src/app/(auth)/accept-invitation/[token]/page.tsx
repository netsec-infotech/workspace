import Link from "next/link"
import { AuthPanel } from "@/components/auth/auth-panel"
import { prisma } from "@/lib/db"
import { getT } from "@/lib/t"
import { AcceptInvitationForm } from "@/components/auth/accept-invitation-form"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("auth.accept_invitation") }
}

export default async function AcceptInvitationPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const [{ token }, { t }] = await Promise.all([params, getT()])

  const invitation = await prisma.invitation.findUnique({
    where: { token },
    include: { client: { select: { name: true } } },
  })

  const isValid = invitation && !invitation.accepted_at && invitation.expires_at > new Date()

  if (!isValid) {
    return (
      <AuthPanel title={t("auth.invitation_unavailable")} description={t("auth.invitation_invalid")}>
        <Link href="/login" className="text-brand text-sm font-medium hover:underline">
          {t("auth.log_in")}
        </Link>
      </AuthPanel>
    )
  }

  const teamName = invitation.client?.name

  // Auth/AcceptInvitation.jsx: the subtitle names the workspace when there is one.
  return (
    <AuthPanel
      title={t("auth.invited_title")}
      description={
        teamName
          ? t("auth.invited_subtitle_client", { name: teamName, email: invitation.email })
          : t("auth.invited_subtitle", { email: invitation.email })
      }
    >
      <AcceptInvitationForm token={token} email={invitation.email} />
      <div className="text-muted-foreground text-center text-sm">
        {t("auth.already_registered")}{" "}
        <Link href="/login" className="text-foreground hover:underline">
          {t("auth.log_in")}
        </Link>
      </div>
    </AuthPanel>
  )
}

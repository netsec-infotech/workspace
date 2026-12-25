import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { EmailServerClient } from "@/components/broadcasting/email-server-client"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("email_server.title") }
}

export default async function EmailServerPage() {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const config = workspaceId
    ? await prisma.workspaceSmtpConfig.findFirst({
        where: { workspace_id: workspaceId },
        select: {
          host: true,
          port: true,
          username: true,
          encryption: true,
          from_email: true,
          from_name: true,
          is_active: true,
        },
      })
    : null
  return <EmailServerClient config={config} />
}

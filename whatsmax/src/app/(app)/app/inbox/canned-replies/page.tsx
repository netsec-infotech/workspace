import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { CannedRepliesClient } from "@/components/inbox/canned-replies-client"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("inbox.canned_replies") }
}

export default async function CannedRepliesPage() {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const replies = workspaceId
    ? await prisma.inboxCannedReply.findMany({
        where: { workspace_id: workspaceId },
        orderBy: { shortcut: "asc" },
      })
    : []
  return (
    <CannedRepliesClient
      replies={replies.map((r) => ({ id: r.id, shortcut: r.shortcut, body: r.body }))}
    />
  )
}

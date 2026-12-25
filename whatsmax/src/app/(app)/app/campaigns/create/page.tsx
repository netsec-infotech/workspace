import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { CampaignWizard } from "@/components/broadcasting/campaign-wizard"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("campaign.new_head_title") }
}

export default async function CreateCampaignPage() {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const [segments, tags] = workspaceId
    ? await Promise.all([
        prisma.segment.findMany({
          where: { workspace_id: workspaceId },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        }),
        prisma.contactTag.findMany({
          where: { workspace_id: workspaceId },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        }),
      ])
    : [[], []]
  return <CampaignWizard segments={segments} tags={tags} />
}

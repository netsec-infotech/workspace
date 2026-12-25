import { notFound } from "next/navigation"
import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { getCampaignWithStats, recentRecipients } from "@/modules/broadcasting/services/campaign-service"
import { CampaignDetailClient } from "@/components/broadcasting/campaign-detail-client"
import { prisma } from "@/lib/db"
import { getT } from "@/lib/t"

export async function generateMetadata({ params }: { params: Promise<{ uuid: string }> }) {
  const { t } = await getT()
  const workspaceId = await getWorkspaceId()
  const { uuid } = await params
  const campaign = workspaceId
    ? await prisma.campaign.findFirst({ where: { uuid, workspace_id: workspaceId }, select: { name: true } })
    : null
  return { title: campaign ? t("campaign.show_head_title", { name: campaign.name }) : t("campaign.title") }
}

export default async function CampaignPage({ params }: { params: Promise<{ uuid: string }> }) {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const { uuid } = await params
  if (!workspaceId) notFound()

  const result = await getCampaignWithStats(workspaceId, uuid)
  if (!result) notFound()
  const { campaign, stats } = result
  const sample = await recentRecipients(campaign.id)
  const payload = campaign.payload_json as { body?: string } | null
  const tpl = campaign.template_ref as { name?: string; language?: string } | null

  return (
    <CampaignDetailClient
      campaign={{
        uuid: campaign.uuid,
        name: campaign.name,
        channel: campaign.channel,
        status: campaign.status,
        audience_type: campaign.audience_type,
        audience_ref: campaign.audience_ref,
        schedule_at: campaign.schedule_at ? campaign.schedule_at.toISOString() : null,
        timezone: campaign.timezone,
        created_at: campaign.created_at.toISOString(),
        body: payload?.body ?? "",
        template_name: tpl?.name ? `${tpl.name} (${tpl.language ?? "en"})` : null,
      }}
      initialStats={stats}
      initialSample={sample}
    />
  )
}

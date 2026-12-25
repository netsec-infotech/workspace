import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { listCampaigns } from "@/modules/broadcasting/services/campaign-service"
import { CampaignsListClient } from "@/components/broadcasting/campaigns-list-client"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("campaign.head_title") }
}

const CHANNELS = new Set(["whatsapp", "sms", "email"])
const STATUSES = new Set(["draft", "queued", "sending", "paused", "completed", "failed"])

/** CampaignController::index — ?channel=&status=&page= filters, 25 per page. */
export default async function CampaignsPage({
  searchParams,
}: {
  searchParams: Promise<{ channel?: string; status?: string; page?: string }>
}) {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const sp = await searchParams
  const filters = {
    channel: sp.channel && CHANNELS.has(sp.channel) ? sp.channel : undefined,
    status: sp.status && STATUSES.has(sp.status) ? sp.status : undefined,
    page: Math.max(1, Number(sp.page) || 1),
  }
  const result = workspaceId
    ? await listCampaigns(workspaceId, filters)
    : { data: [], meta: { total: 0, page: 1, per_page: 25, last_page: 1 } }

  return <CampaignsListClient campaigns={result.data} meta={result.meta} filters={filters} />
}

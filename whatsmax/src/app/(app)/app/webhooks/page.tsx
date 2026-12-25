import { requireUserPage } from "@/lib/session"
import { prisma } from "@/lib/db"
import { WebhooksClient, type WebhookRow } from "@/components/developer/webhooks-client"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("webhook.title") }
}

export default async function WebhooksPage() {
  const user = await requireUserPage()

  const endpoints = await prisma.webhookEndpoint.findMany({
    where: { user_id: user.id },
    orderBy: { id: "desc" },
    include: { deliveries: { orderBy: { id: "desc" }, take: 5 } },
  })

  const rows: WebhookRow[] = endpoints.map((e) => ({
    id: e.id,
    url: e.url,
    description: e.description,
    events: (e.events as string[] | null) ?? [],
    enabled: e.enabled,
    created_at: e.created_at.toISOString(),
    recent_deliveries: e.deliveries.map((d) => ({
      id: d.id,
      event: d.event,
      response_status: d.response_status,
      attempts: d.attempts,
      delivered_at: d.delivered_at?.toISOString() ?? null,
      created_at: d.created_at.toISOString(),
    })),
  }))

  return <WebhooksClient endpoints={rows} />
}

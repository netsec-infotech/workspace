import { prisma } from "@/lib/db"
import { handler, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { streamCsv, csvDate } from "@/lib/csv"

type Ctx = { params: Promise<{ campaign: string }> }

/**
 * Port of Client\Reports\ExportController@campaignRecipients.
 *
 * The segment accepts either the campaign's numeric id or its uuid — the client
 * app routes campaigns by uuid, the Laravel export by id. `?status=` applies
 * the campaign report's recipient filter to the export.
 */
const STATUSES = ["queued", "sent", "delivered", "read", "failed"] as const

export const GET = handler(async (req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { campaign: param } = await ctx.params
  const statusParam = new URL(req.url).searchParams.get("status") ?? ""
  const status = (STATUSES as readonly string[]).includes(statusParam)
    ? (statusParam as (typeof STATUSES)[number])
    : undefined

  const numeric = Number(param)
  const campaign = await prisma.campaign.findFirst({
    where: {
      workspace_id: workspaceId,
      ...(Number.isInteger(numeric) && numeric > 0
        ? { id: numericParam(param, "Campaign") }
        : { uuid: param }),
    },
    select: { id: true },
  })
  if (!campaign) throw notFound("Campaign not found.")

  return streamCsv(
    `campaign-${campaign.id}-recipients.csv`,
    [
      "Recipient ID",
      "Contact ID",
      "Status",
      "Sent At",
      "Delivered At",
      "Read At",
      "Failed Reason",
    ],
    async function* () {
      let cursor = 0
      for (;;) {
        const rows = await prisma.campaignRecipient.findMany({
          where: { campaign_id: campaign.id, id: { gt: cursor }, ...(status ? { status } : {}) },
          orderBy: { id: "asc" },
          take: 500,
        })
        if (rows.length === 0) return
        cursor = rows[rows.length - 1].id

        for (const r of rows) {
          yield [
            r.id,
            r.contact_id,
            r.status,
            csvDate(r.sent_at),
            csvDate(r.delivered_at),
            csvDate(r.read_at),
            r.failed_reason ?? "",
          ]
        }
      }
    }
  )
})

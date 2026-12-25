import { NextResponse } from "next/server"
import { handler } from "@/lib/api"
import { prisma } from "@/lib/db"
import { TRACKING_PIXEL, isLikelyBot } from "@/modules/broadcasting/services/email-tracking"
import { updateCampaignTotals } from "@/modules/broadcasting/services/totals"

type Ctx = { params: Promise<{ token: string }> }

function pixel(): NextResponse {
  return new NextResponse(TRACKING_PIXEL as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": "image/gif",
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      Pragma: "no-cache",
      Expires: "0",
    },
  })
}

/** GET /api/track/email/open/{token} — open-tracking pixel. */
export const GET = handler(async (req, ctx: Ctx) => {
  const { token } = await ctx.params
  const ua = req.headers.get("user-agent")

  if (!isLikelyBot(ua)) {
    const recipient = await prisma.campaignRecipient.findFirst({ where: { tracking_token: token } })
    if (recipient && !["read", "failed"].includes(recipient.status)) {
      const now = new Date()
      await prisma.campaignRecipient.update({
        where: { id: recipient.id },
        data: {
          status: "read",
          read_at: now,
          ...(recipient.delivered_at ? {} : { delivered_at: now }),
        },
      })
      await updateCampaignTotals(recipient.campaign_id)
    }
  }

  return pixel()
})

import { NextResponse } from "next/server"
import { handler, fail } from "@/lib/api"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { isLikelyBot, verifyClickSignature } from "@/modules/broadcasting/services/email-tracking"
import { updateCampaignTotals } from "@/modules/broadcasting/services/totals"

/**
 * GET /api/track/email/click?token=&url=&sig= — signed click-tracking redirect.
 * The HMAC signature covers token+url so ?url= cannot be tampered into an open
 * redirect.
 */
export const GET = handler(async (req) => {
  const { searchParams } = new URL(req.url)
  const token = searchParams.get("token") ?? ""
  const sig = searchParams.get("sig") ?? ""
  let url = searchParams.get("url") ?? "/"

  if (!token || !sig || !verifyClickSignature(token, url, sig)) {
    return fail("Invalid or expired tracking link.", 403)
  }

  // Defence-in-depth: only follow http/https.
  if (!url.startsWith("http://") && !url.startsWith("https://")) url = "/"

  if (!isLikelyBot(req.headers.get("user-agent"))) {
    const recipient = await prisma.campaignRecipient.findFirst({ where: { tracking_token: token } })
    if (recipient) {
      const now = new Date()
      const isRead = ["read", "failed"].includes(recipient.status)
      await prisma.campaignRecipient.update({
        where: { id: recipient.id },
        data: {
          clicked_at: recipient.clicked_at ?? now,
          ...(isRead ? {} : { status: "read", read_at: recipient.read_at ?? now }),
          ...(recipient.delivered_at ? {} : { delivered_at: now }),
        },
      })
      await updateCampaignTotals(recipient.campaign_id)
    }
  }

  const target = url.startsWith("http") ? url : `${env.appUrl.replace(/\/$/, "")}${url}`
  return NextResponse.redirect(target, 302)
})

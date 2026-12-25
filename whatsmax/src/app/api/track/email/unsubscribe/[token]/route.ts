import { NextResponse } from "next/server"
import { handler } from "@/lib/api"
import { prisma } from "@/lib/db"

type Ctx = { params: Promise<{ token: string }> }

function page(message: string, success: boolean): NextResponse {
  const color = success ? "#16a34a" : "#dc2626"
  const icon = success ? "✓" : "✗"
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Unsubscribe</title>
<style>body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f9fafb;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}.card{background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.1);padding:40px 48px;max-width:420px;text-align:center}.icon{font-size:40px;color:${color}}h1{font-size:20px;color:#111827;margin:16px 0 8px}p{font-size:14px;color:#6b7280;line-height:1.6;margin:0}</style>
</head><body><div class="card"><div class="icon">${icon}</div><h1>Email Preferences</h1><p>${message}</p></div></body></html>`
  return new NextResponse(html, { status: 200, headers: { "Content-Type": "text/html" } })
}

async function processUnsubscribe(token: string): Promise<boolean> {
  const recipient = await prisma.campaignRecipient.findFirst({ where: { unsubscribe_token: token } })
  if (!recipient) return false

  const now = new Date()
  await prisma.campaignRecipient.update({
    where: { id: recipient.id },
    data: { opted_out_at: recipient.opted_out_at ?? now },
  })
  // Opt the contact out of email so future campaigns skip them.
  await prisma.contact.update({
    where: { id: recipient.contact_id },
    data: { opt_in_email: false },
  })
  return true
}

/** GET — confirmation page shown to the recipient. */
export const GET = handler(async (_req, ctx: Ctx) => {
  const { token } = await ctx.params
  const ok = await processUnsubscribe(token)
  return ok
    ? page(
        "You have been unsubscribed successfully. You will no longer receive emails from this campaign.",
        true
      )
    : page("Invalid or already processed unsubscribe link.", false)
})

/** POST — RFC 8058 one-click (mail clients POST silently). */
export const POST = handler(async (_req, ctx: Ctx) => {
  const { token } = await ctx.params
  await processUnsubscribe(token)
  return new NextResponse("", { status: 200 })
})

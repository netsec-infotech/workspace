import type { Prisma, PrismaClient } from "@prisma/client"
import { periodOf } from "./support"

/**
 * Plan usage meters, recomputed from the rows the other seeders wrote.
 *
 * Nothing here is invented: each meter is a COUNT over the data that already
 * exists in the same calendar month, using the same metric keys the app tracks
 * (see the table in src/lib/usage.ts). So the usage a plan-limit check reads
 * matches what the workspace can be seen to have done.
 */

export async function seedUsageMeters(prisma: PrismaClient, workspaceId: number): Promise<void> {
  const counts = new Map<string, number>()
  const bump = (metric: string, at: Date, amount = 1) => {
    const key = `${metric}:${periodOf(at)}`
    counts.set(key, (counts.get(key) ?? 0) + amount)
  }

  // messages_<channel> + whatsapp_messages — outbound only, which is what
  // `sendCampaignMessage` meters.
  const messages = await prisma.message.findMany({
    where: { direction: "out", conversation: { workspace_id: workspaceId } },
    select: { channel: true, created_at: true },
  })
  for (const m of messages) {
    bump(`messages_${m.channel}`, m.created_at)
    if (m.channel === "whatsapp" || m.channel === "whatsapp_qr") {
      bump("whatsapp_messages", m.created_at)
    }
  }

  // campaigns — one per launch (anything past draft).
  const campaigns = await prisma.campaign.findMany({
    where: { workspace_id: workspaceId, status: { not: "draft" } },
    select: { created_at: true },
  })
  for (const c of campaigns) bump("campaigns", c.created_at)

  // contacts — imported contacts, metered by the ecommerce/CSV importers.
  const contacts = await prisma.contact.findMany({
    where: { workspace_id: workspaceId, source: { in: ["csv_import", "shopify", "woocommerce"] } },
    select: { created_at: true },
  })
  for (const c of contacts) bump("contacts", c.created_at)

  // social_posts — one per published post.
  const posts = await prisma.socialMediaPost.findMany({
    where: { workspace_id: workspaceId, status: "published" },
    select: { published_at: true, created_at: true },
  })
  for (const p of posts) bump("social_posts", p.published_at ?? p.created_at)

  // lead_credits — one per scraped lead.
  const leads = await prisma.lead.findMany({
    where: { workspace_id: workspaceId },
    select: { created_at: true },
  })
  for (const l of leads) bump("lead_credits", l.created_at)

  // ai_tokens — prompt + completion, the unit gateway.ts meters.
  const runs = await prisma.aiRun.findMany({
    where: { chatbot_id: { in: await chatbotIds(prisma, workspaceId) } },
    select: { prompt_tokens: true, completion_tokens: true, created_at: true },
  })
  for (const r of runs) {
    bump("ai_tokens", r.created_at, r.prompt_tokens + r.completion_tokens)
    bump("ai_messages", r.created_at)
  }

  const rows: Prisma.UsageMeterCreateManyInput[] = []
  for (const [key, value] of counts) {
    const separator = key.lastIndexOf(":")
    rows.push({
      workspace_id: workspaceId,
      metric: key.slice(0, separator),
      period: Number(key.slice(separator + 1)),
      value,
    })
  }
  if (rows.length === 0) return

  // Idempotent: a re-seed recomputes rather than doubling.
  await prisma.usageMeter.deleteMany({ where: { workspace_id: workspaceId } })
  await prisma.usageMeter.createMany({ data: rows, skipDuplicates: true })
}

async function chatbotIds(prisma: PrismaClient, workspaceId: number): Promise<number[]> {
  const bots = await prisma.aiChatbot.findMany({
    where: { workspace_id: workspaceId },
    select: { id: true },
  })
  return bots.map((b) => b.id)
}

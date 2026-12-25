import { prisma } from "@/lib/db"
import { handler, ok, notFound } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { maskContact } from "@/lib/demo"

type Ctx = { params: Promise<{ uuid: string }> }

export const GET = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const { uuid } = await ctx.params
  const campaign = await prisma.campaign.findFirst({ where: { uuid, workspace_id: workspaceId } })
  if (!campaign) throw notFound("Campaign not found.")

  const recipients = await prisma.campaignRecipient.findMany({
    where: { campaign_id: campaign.id },
    orderBy: { id: "asc" },
    take: 200,
  })
  const contacts = await prisma.contact.findMany({
    where: { id: { in: recipients.map((r) => r.contact_id) } },
    select: { id: true, first_name: true, last_name: true, phone_e164: true, email: true },
  })
  const byId = new Map(contacts.map((c) => [c.id, c]))

  return ok(
    recipients.map((r) => ({
      id: r.id,
      status: r.status,
      // Contact::demoMask — the recipient table shows names and phone numbers.
      contact: byId.has(r.contact_id)
        ? maskContact(byId.get(r.contact_id)!)
        : { first_name: null, last_name: null, phone_e164: null, email: null },
    }))
  )
})

import { prisma } from "@/lib/db"
import { handler, noContent, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"

/**
 * DELETE /api/app/whatsapp/waba/[id] — disconnect a WhatsApp Business Account.
 * Port of WhatsappSetupController@destroy.
 *
 * Its phone numbers and the ChannelAccount rows that route inbound messages go
 * with it, otherwise the inbox keeps a channel pointing at an account we no
 * longer hold a token for.
 */

type Ctx = { params: Promise<{ id: string }> }

export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "WABA")

  const waba = await prisma.whatsappBusinessAccount.findFirst({
    where: { id, workspace_id: workspaceId },
  })
  if (!waba) throw notFound("WhatsApp Business Account not found.")

  await prisma.$transaction([
    prisma.channelAccount.deleteMany({
      where: {
        workspace_id: workspaceId,
        channel: "whatsapp",
        business_account_id: waba.waba_id,
      },
    }),
    prisma.whatsappPhoneNumber.deleteMany({ where: { waba_id_fk: waba.id } }),
    prisma.whatsappBusinessAccount.delete({ where: { id: waba.id } }),
  ])

  return noContent()
})

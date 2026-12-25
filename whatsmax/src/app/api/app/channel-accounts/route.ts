import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { encryptJson } from "@/lib/crypto"
import { CHANNEL_KEYS } from "@/modules/inbox/services/channel-registry"

/**
 * Channel accounts a conversation can be started on. Mirrors InboxController
 * (index / show / channelAccounts): only `status = active`, ordered by channel
 * then display name.
 */
export const GET = handler(async () => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const accounts = await prisma.channelAccount.findMany({
    where: { workspace_id: workspaceId, status: "active" },
    select: {
      id: true,
      channel: true,
      display_name: true,
      phone_number_id: true,
      business_account_id: true,
      status: true,
      created_at: true,
    },
    orderBy: [{ channel: "asc" }, { display_name: "asc" }],
  })
  return ok(accounts)
})

const createSchema = z.object({
  channel: z.enum(CHANNEL_KEYS),
  display_name: z.string().min(1).max(128),
  phone_number_id: z.string().max(64).optional().nullable(),
  business_account_id: z.string().max(64).optional().nullable(),
  access_token: z.string().min(1),
})

/**
 * Generic, unvalidated account creation. NOT used by Channel Setup any more:
 * WhatsApp goes through /api/app/whatsapp/{embedded-signup,manual} and
 * Instagram / Messenger through /api/app/inbox/setup/** — those validate the
 * token against Graph, write the meta_json the inbound webhooks match on and
 * wire the webhook subscriptions.
 */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, createSchema)

  const account = await prisma.channelAccount.create({
    data: {
      workspace_id: workspaceId,
      channel: data.channel,
      provider: "meta",
      display_name: data.display_name,
      phone_number_id: data.phone_number_id ?? null,
      business_account_id: data.business_account_id ?? null,
      credentials: encryptJson({ access_token: data.access_token }),
      status: "active",
    },
    select: { id: true, channel: true, display_name: true, status: true },
  })
  return created(account)
})

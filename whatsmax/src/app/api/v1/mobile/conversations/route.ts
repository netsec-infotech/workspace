import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { ok, created } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer } from "@/lib/bearer"
import { logConversationCreated } from "@/modules/inbox/services/activity"
import { randomUUID } from "crypto"
import { formatConversation } from "../../_lib/mobile"
import { pageParam } from "../../_lib/pagination"
import { mobileStartSchema } from "../../_lib/schemas"
import { mobileHandler, parseInput, abortError } from "../../_lib/http"

const CONVO_INCLUDE = {
  contact: true,
  channelAccount: true,
  labels: { include: { label: true } },
  messages: { orderBy: { id: "desc" as const }, take: 1 },
}

/** GET /api/v1/mobile/conversations — agent inbox list with folder + filters. */
export const GET = mobileHandler(async (req) => {
  const { workspaceId, user } = await requireBearer(req)
  const sp = new URL(req.url).searchParams
  const folder = sp.get("folder") ?? "all"

  const where: Prisma.ConversationWhereInput = { workspace_id: workspaceId }
  if (folder === "mine") where.assigned_user_id = user.id
  else if (folder === "unassigned") where.assigned_user_id = null
  if (folder === "resolved") where.status = "resolved"
  else if (folder === "snoozed") where.status = "snoozed"
  else where.status = "open"

  const channel = sp.get("channel")
  if (channel) where.channelAccount = { channel: channel as never }
  const accountId = sp.get("account_id")
  if (accountId) where.channel_account_id = Number(accountId)
  const labelId = sp.get("label_id")
  if (labelId) where.labels = { some: { label_id: Number(labelId) } }
  const search = sp.get("search")
  if (search) {
    where.contact = {
      OR: [
        { first_name: { contains: search } },
        { last_name: { contains: search } },
        { phone_e164: { contains: search } },
        { email: { contains: search } },
      ],
    }
  }

  const perPage = 30
  const page = pageParam(req)
  const [total, rows] = await Promise.all([
    prisma.conversation.count({ where }),
    prisma.conversation.findMany({
      where,
      include: CONVO_INCLUDE,
      orderBy: { last_message_at: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
  ])

  return ok({
    data: await Promise.all(rows.map((c) => formatConversation(c))),
    meta: { current_page: page, last_page: Math.max(1, Math.ceil(total / perPage)), total },
  })
})

/** POST /api/v1/mobile/conversations — start (or reuse) a conversation. */
export const POST = mobileHandler(async (req) => {
  const { workspaceId, user } = await requireBearer(req)
  guardDemo()
  const data = await parseInput(req, mobileStartSchema)

  // ChannelAccount::where(workspace)->where(status active)->findOrFail()
  const account = await prisma.channelAccount.findFirst({
    where: { id: data.channel_account_id, workspace_id: workspaceId, status: "active" },
  })
  if (!account) throw abortError(404, "Channel account not found.")
  // Laravel does not check the contact; the port refuses a foreign contact id.
  const contact = await prisma.contact.findFirst({
    where: { id: data.contact_id, workspace_id: workspaceId, deleted_at: null },
    select: { id: true },
  })
  if (!contact) throw abortError(404, "Contact not found.")

  // Conversation::firstOrCreate([ws, contact, account], ['status' => 'open']):
  // any existing thread for the pair is reused whatever its status, and a new
  // one is created unassigned (no assigned_user_id / handover side effects).
  let convo = await prisma.conversation.findFirst({
    where: { workspace_id: workspaceId, contact_id: contact.id, channel_account_id: account.id },
    orderBy: { id: "asc" },
    select: { id: true },
  })
  if (!convo) {
    convo = await prisma.conversation.create({
      data: {
        uuid: randomUUID(),
        workspace_id: workspaceId,
        contact_id: contact.id,
        channel_account_id: account.id,
        status: "open",
      },
      select: { id: true },
    })
    // Conversation::created hook (actor = the Sanctum user).
    await logConversationCreated({ id: convo.id, workspace_id: workspaceId, status: "open" }, user.id)
  }

  const full = await prisma.conversation.findFirst({
    where: { id: convo.id },
    include: CONVO_INCLUDE,
  })
  return created({ conversation: full ? await formatConversation(full) : null })
})

import { notFound } from "next/navigation"
import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { getRealtimeClientConfig } from "@/lib/pusher"
import { getThread } from "@/modules/inbox/services/inbox-service"
import { InboxFrame } from "@/components/inbox/inbox-frame"
import { InboxThread } from "@/components/inbox/inbox-thread"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("inbox.conversation") }
}

export default async function ConversationPage({
  params,
}: {
  params: Promise<{ uuid: string }>
}) {
  const user = await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const { uuid } = await params
  if (!workspaceId) notFound()

  // InboxController@show: the thread service already computes the session
  // window (workspace + contact scoped, like Conversation::isWhatsappWindowOpen),
  // the team members and the Orders-tab flag — reuse them rather than recompute.
  let thread
  try {
    thread = await getThread(workspaceId, uuid)
  } catch {
    notFound()
  }
  const { conversation, messages, hasMoreMessages, teamMembers, hasEcommerceStore } = thread

  const [allLabels, accounts, realtime] = await Promise.all([
    prisma.inboxLabel.findMany({ where: { workspace_id: workspaceId }, orderBy: { name: "asc" } }),
    prisma.channelAccount.findMany({
      where: { workspace_id: workspaceId, status: "active" },
      select: { id: true, channel: true, display_name: true, phone_number_id: true },
      orderBy: [{ channel: "asc" }, { display_name: "asc" }],
    }),
    getRealtimeClientConfig(),
  ])

  const channel = conversation.channelAccount?.channel ?? "whatsapp"

  return (
    <InboxFrame
      workspaceId={workspaceId}
      activeUuid={uuid}
      labels={allLabels.map((l) => ({ id: l.id, name: l.name, color: l.color }))}
      channelAccounts={accounts.map((a) => ({
        id: a.id,
        channel: a.channel,
        display_name: a.display_name,
        phone_number_id: a.phone_number_id,
      }))}
      realtime={realtime}
    >
      <InboxThread
        conversation={{
          id: conversation.id,
          uuid: conversation.uuid,
          status: conversation.status,
          assigned_user_id: conversation.assigned_user_id,
          assigned_to: conversation.assigned_to,
          is_whatsapp_window_open: conversation.is_whatsapp_window_open,
          channel,
          channel_account_name: conversation.channelAccount?.display_name ?? null,
          contact: {
            uuid: conversation.contact.uuid,
            first_name: conversation.contact.first_name,
            last_name: conversation.contact.last_name,
            phone_e164: conversation.contact.phone_e164,
            email: conversation.contact.email,
            opt_in_whatsapp: conversation.contact.opt_in_whatsapp,
            opt_in_sms: conversation.contact.opt_in_sms,
            opt_in_email: conversation.contact.opt_in_email,
          },
        }}
        initialMessages={messages.map((m) => ({
          id: m.id,
          direction: m.direction,
          type: m.type,
          body: m.body,
          status: m.status,
          sent_at: m.sent_at?.toISOString() ?? m.created_at.toISOString(),
          payload: m.payload ?? undefined,
        }))}
        initialHasMore={hasMoreMessages}
        hasEcommerceStore={hasEcommerceStore}
        teamMembers={teamMembers.map((m) => ({ id: m.id, name: m.name, email: m.email }))}
        allLabels={allLabels.map((l) => ({ id: l.id, name: l.name, color: l.color }))}
        activeLabels={conversation.labels.map((l) => ({
          id: l.label.id,
          name: l.label.name,
          color: l.label.color,
        }))}
        currentUserId={user.id}
      />
    </InboxFrame>
  )
}

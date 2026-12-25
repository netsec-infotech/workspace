import { redirect } from "next/navigation"
import { MessageSquare } from "lucide-react"
import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { getRealtimeClientConfig } from "@/lib/pusher"
import { InboxFrame } from "@/components/inbox/inbox-frame"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("inbox.title") }
}

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await requireUserPage()
  const { t } = await getT()
  const workspaceId = (await getWorkspaceId()) ?? 0

  // Notification links stored before the port linked straight to the thread
  // used `/app/inbox?c=<uuid>` — honour them.
  const sp = await searchParams
  const c = typeof sp.c === "string" ? sp.c : undefined
  if (c && /^[0-9a-f-]{36}$/i.test(c)) redirect(`/app/inbox/${c}`)

  const [labels, accounts, realtime] = await Promise.all([
    prisma.inboxLabel.findMany({
      where: { workspace_id: workspaceId },
      orderBy: { name: "asc" },
    }),
    // InboxController@index: active accounts only, ordered by channel + name.
    prisma.channelAccount.findMany({
      where: { workspace_id: workspaceId, status: "active" },
      select: { id: true, channel: true, display_name: true, phone_number_id: true },
      orderBy: [{ channel: "asc" }, { display_name: "asc" }],
    }),
    getRealtimeClientConfig(),
  ])

  return (
    <InboxFrame
      workspaceId={workspaceId}
      labels={labels.map((l) => ({ id: l.id, name: l.name, color: l.color }))}
      channelAccounts={accounts.map((a) => ({
        id: a.id,
        channel: a.channel,
        display_name: a.display_name,
        phone_number_id: a.phone_number_id,
      }))}
      realtime={realtime}
    >
      <div className="flex flex-1 items-center justify-center bg-muted/50">
        <div className="text-center">
          <div className="mx-auto mb-4 h-16 w-16 rounded-2xl bg-muted flex items-center justify-center">
            <MessageSquare className="h-8 w-8 text-muted-foreground/60" />
          </div>
          <p className="text-base font-semibold text-muted-foreground">{t("inbox.select_conversation")}</p>
          <p className="text-sm text-muted-foreground mt-1">
            {t("inbox.select_conversation_desc")}
          </p>
        </div>
      </div>
    </InboxFrame>
  )
}

import { prisma } from "@/lib/db"
import { ok } from "@/lib/api"
import { requireBearer } from "@/lib/bearer"
import { mobileHandler } from "../../../_lib/http"

/** GET /api/v1/mobile/inbox/setup — bootstrap: labels, canned replies, accounts, team. */
export const GET = mobileHandler(async (req) => {
  const { workspaceId } = await requireBearer(req)

  const [labels, cannedReplies, channelAccounts, teamMembers] = await Promise.all([
    prisma.inboxLabel.findMany({
      where: { workspace_id: workspaceId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, color: true },
    }),
    prisma.inboxCannedReply.findMany({
      where: { workspace_id: workspaceId },
      orderBy: { shortcut: "asc" },
      select: { id: true, shortcut: true, body: true },
    }),
    prisma.channelAccount.findMany({
      where: { workspace_id: workspaceId, status: "active" },
      orderBy: [{ channel: "asc" }, { display_name: "asc" }],
      select: { id: true, channel: true, display_name: true, phone_number_id: true },
    }),
    // MobileInboxController@setup: User::where('workspace_id', $wsId) — the
    // same rule the assign endpoint validates against.
    prisma.user.findMany({
      where: { workspace_id: workspaceId },
      select: { id: true, name: true, email: true },
      orderBy: { name: "asc" },
    }),
  ])

  return ok({
    labels,
    canned_replies: cannedReplies,
    channel_accounts: channelAccounts.map((ca) => ({
      id: ca.id,
      channel: ca.channel,
      display_name: ca.display_name,
      phone_number_id: ca.phone_number_id,
    })),
    team_members: teamMembers,
  })
})

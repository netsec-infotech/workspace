/**
 * Removes throwaway tenants left behind when an integration test run is
 * interrupted before its afterAll hook (`npm run test:clean`).
 *
 * Scope is deliberately narrow: only users whose email ends in the reserved
 * @whatsmax.test domain, and only workspaces those users own. The seeded demo
 * tenant and every real row are untouched.
 */
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()
const TEST_DOMAIN = "@whatsmax.test"

async function main() {
  const users = await db.user.findMany({
    where: { email: { endsWith: TEST_DOMAIN } },
    select: { id: true, email: true },
  })
  if (users.length === 0) {
    console.log("Nothing to clean — no @whatsmax.test tenants found.")
    return
  }

  const userIds = users.map((u) => u.id)
  const workspaces = await db.workspace.findMany({
    where: { owner_id: { in: userIds } },
    select: { id: true },
  })
  const wsIds = workspaces.map((w) => w.id)

  console.log(`Removing ${users.length} test user(s) and ${wsIds.length} workspace(s):`)
  for (const u of users) console.log(`  - ${u.email}`)

  if (wsIds.length) {
    const convos = await db.conversation.findMany({
      where: { workspace_id: { in: wsIds } },
      select: { id: true },
    })
    const convoIds = convos.map((c) => c.id)
    if (convoIds.length) {
      await db.internalNote.deleteMany({ where: { conversation_id: { in: convoIds } } })
      await db.inboxLabelConversation.deleteMany({ where: { conversation_id: { in: convoIds } } })
      await db.message.deleteMany({ where: { conversation_id: { in: convoIds } } })
      await db.conversation.deleteMany({ where: { id: { in: convoIds } } })
    }

    await db.socialMediaPostAccount.deleteMany({
      where: { post: { workspace_id: { in: wsIds } } },
    })
    await db.socialMediaPost.deleteMany({ where: { workspace_id: { in: wsIds } } })
    await db.socialMediaAccount.deleteMany({ where: { workspace_id: { in: wsIds } } })

    await db.campaignRecipient.deleteMany({
      where: { campaign: { workspace_id: { in: wsIds } } },
    })
    await db.campaign.deleteMany({ where: { workspace_id: { in: wsIds } } })

    await db.automationRunLog.deleteMany({
      where: { run: { automation: { workspace_id: { in: wsIds } } } },
    })
    await db.automationRun.deleteMany({
      where: { automation: { workspace_id: { in: wsIds } } },
    })
    await db.automation.deleteMany({ where: { workspace_id: { in: wsIds } } })

    await db.contactTagPivot.deleteMany({ where: { tag: { workspace_id: { in: wsIds } } } })
    await db.segmentContact.deleteMany({ where: { segment: { workspace_id: { in: wsIds } } } })
    await db.contactTag.deleteMany({ where: { workspace_id: { in: wsIds } } })
    await db.segment.deleteMany({ where: { workspace_id: { in: wsIds } } })
    await db.inboxLabel.deleteMany({ where: { workspace_id: { in: wsIds } } })
    await db.inboxCannedReply.deleteMany({ where: { workspace_id: { in: wsIds } } })
    await db.contact.deleteMany({ where: { workspace_id: { in: wsIds } } })
    await db.channelAccount.deleteMany({ where: { workspace_id: { in: wsIds } } })
    await db.whatsappWidget.deleteMany({ where: { workspace_id: { in: wsIds } } })
    await db.whatsappAutoReply.deleteMany({ where: { workspace_id: { in: wsIds } } })
    await db.whatsappTemplate.deleteMany({ where: { workspace_id: { in: wsIds } } })
    await db.whatsappBusinessAccount.deleteMany({ where: { workspace_id: { in: wsIds } } })
    await db.ecommerceStore.deleteMany({ where: { workspace_id: { in: wsIds } } })
    await db.lead.deleteMany({ where: { workspace_id: { in: wsIds } } })
  }

  await db.invitation.deleteMany({ where: { invited_by: { in: userIds } } })
  await db.personalAccessToken.deleteMany({ where: { tokenable_id: { in: userIds } } })
  await db.workspaceUser.deleteMany({
    where: { OR: [{ workspace_id: { in: wsIds } }, { user_id: { in: userIds } }] },
  })
  await db.workspace.deleteMany({ where: { id: { in: wsIds } } })
  await db.user.deleteMany({ where: { id: { in: userIds } } })

  console.log("Done.")
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())

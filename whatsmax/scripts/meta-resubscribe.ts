import { prisma } from "@/lib/db"
import { resubscribe } from "@/modules/inbox/services/meta-subscription"
import { FAILURE, SUCCESS, flags, out, run } from "./_cli"

/**
 * `npm run meta:resubscribe -- [--workspace=<id>]` — mirrors MetaResubscribeCommand.
 *
 * Re-runs the Meta app-level and page-level webhook subscriptions for every
 * connected Instagram/Messenger channel account. Run once after upgrading —
 * accounts connected by older versions were never subscribed at the page
 * level, so Meta silently delivered no inbound messages for them.
 */
const opts = flags({ workspace: { type: "string" } })

run(async () => {
  const workspaceId = opts.workspace ? Number(opts.workspace) : null
  const accounts = await prisma.channelAccount.findMany({
    where: {
      channel: { in: ["instagram", "messenger"] },
      ...(workspaceId ? { workspace_id: workspaceId } : {}),
    },
    orderBy: { id: "asc" },
  })

  if (accounts.length === 0) {
    out.info("No Instagram/Messenger channel accounts found.")
    return SUCCESS
  }

  let failed = 0
  for (const account of accounts) {
    const result = await resubscribe(account)
    out.line(
      `[${account.channel}] #${account.id} ${account.display_name} (workspace ${account.workspace_id}): ${
        result.ok ? "\x1b[32mOK\x1b[0m" : "\x1b[31mFAILED\x1b[0m"
      }`
    )
    for (const step of result.steps) out.line(`    - ${step.key}: ${step.detail}`)
    if (!result.ok) failed++
  }

  out.line()
  out.info(`${accounts.length} account(s) processed, ${failed} failed.`)
  return failed === 0 ? SUCCESS : FAILURE
})

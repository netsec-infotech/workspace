import { prisma } from "@/lib/db"
import { handler, ok, fail } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { syncTemplatesForWaba } from "@/modules/whatsapp/services/template-status"

/**
 * POST /api/app/whatsapp/templates/sync
 * Port of WhatsappTemplateController::sync — pull templates from Meta for the
 * workspace's connected WABA(s) and upsert them locally.
 */
export const POST = handler(async () => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()

  const wabas = await prisma.whatsappBusinessAccount.findMany({
    where: { workspace_id: workspaceId },
    select: { id: true },
  })
  if (wabas.length === 0) {
    return fail("Connect a WhatsApp Business Account before syncing templates.", 422)
  }

  try {
    for (const waba of wabas) {
      await syncTemplatesForWaba(waba.id)
    }
  } catch (e) {
    console.warn("[wa-templates] sync failed", { workspaceId, error: (e as Error).message })
    return fail(`Could not sync templates from Meta: ${(e as Error).message}`, 422)
  }

  const count = await prisma.whatsappTemplate.count({ where: { workspace_id: workspaceId } })
  return ok({ success: true, count, message: `Synced templates from Meta (${count} in your workspace).` })
})

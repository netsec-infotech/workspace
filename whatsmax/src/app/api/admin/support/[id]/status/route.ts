import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, notFound, numericParam } from "@/lib/api"
import { requirePermission } from "@/lib/rbac"
import { logAdmin } from "@/lib/admin-audit"
import { guardDemo } from "@/lib/demo"
import { mailStatusChanged } from "@/modules/shared/services/support-mail"

type Ctx = { params: Promise<{ id: string }> }

const statusSchema = z.object({
  status: z.enum(["open", "in_progress", "closed"]),
})

export const POST = handler(async (req, ctx: Ctx) => {
  const admin = await requirePermission("manage_settings")
  guardDemo()
  const id = numericParam((await ctx.params).id, "Support")

  const ticket = await prisma.supportTicket.findUnique({ where: { id } })
  if (!ticket) throw notFound("Ticket not found.")

  const { status } = await parseBody(req, statusSchema)
  const updated = await prisma.supportTicket.update({ where: { id }, data: { status } })

  // Only a real transition is worth an email.
  if (ticket.status !== status) {
    await mailStatusChanged(ticket, status).catch((e) =>
      console.error("[support] status-changed mail failed:", e)
    )
  }

  await logAdmin(admin, "support.status_changed", { type: "SupportTicket", id, user_id: ticket.user_id, meta: { status: updated.status } }, req)
  return ok({ id: updated.id, status: updated.status })
})

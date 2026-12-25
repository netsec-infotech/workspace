import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, noContent, notFound, numericParam } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { widgetSchema } from "@/modules/whatsapp/schemas"

type Ctx = { params: Promise<{ id: string }> }

async function find(workspaceId: number, id: number) {
  const widget = await prisma.whatsappWidget.findFirst({
    where: { id, workspace_id: workspaceId },
  })
  if (!widget) throw notFound("Widget not found.")
  return widget
}

export const PUT = handler(async (req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Widget")
  await find(workspaceId, id)
  const data = await parseBody(req, widgetSchema)
  const widget = await prisma.whatsappWidget.update({
    where: { id },
    data: {
      name: data.name ?? null,
      phone_number_id: data.phone_number_id ?? null,
      display_phone: data.display_phone,
      prefilled_message: data.prefilled_message ?? null,
      greeting_message: data.greeting_message ?? null,
      agent_name: data.agent_name ?? null,
      ...(data.agent_avatar_color ? { agent_avatar_color: data.agent_avatar_color } : {}),
      ...(data.button_color ? { button_color: data.button_color } : {}),
      position: data.position,
      // Only written when the key was sent — an edit that omits the allow-list or
      // the schedule must never wipe it (WhatsappWidgetController@update).
      ...(data.allowed_domains !== undefined
        ? { allowed_domains: (data.allowed_domains ?? []) as never }
        : {}),
      ...(data.working_hours_json !== undefined
        ? {
            working_hours_json:
              data.working_hours_json === null ? Prisma.DbNull : (data.working_hours_json as never),
          }
        : {}),
    },
  })
  return ok(widget)
})

export const DELETE = handler(async (_req, ctx: Ctx) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const id = numericParam((await ctx.params).id, "Widget")
  await find(workspaceId, id)
  await prisma.whatsappWidget.delete({ where: { id } })
  return noContent()
})

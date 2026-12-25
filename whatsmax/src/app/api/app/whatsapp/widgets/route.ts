import { nanoid } from "nanoid"
import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { requireWorkspaceId } from "@/lib/tenancy"
import { guardDemo } from "@/lib/demo"
import { widgetSchema } from "@/modules/whatsapp/schemas"

export const GET = handler(async () => {
  await requireUser()
  const workspaceId = await requireWorkspaceId()
  const widgets = await prisma.whatsappWidget.findMany({
    where: { workspace_id: workspaceId },
    orderBy: { id: "desc" },
  })
  return ok(widgets)
})

/** Mirrors WhatsappWidgetController@store. */
export const POST = handler(async (req) => {
  await requireUser()
  guardDemo()
  const workspaceId = await requireWorkspaceId()
  const data = await parseBody(req, widgetSchema)
  const widget = await prisma.whatsappWidget.create({
    data: {
      workspace_id: workspaceId,
      widget_key: nanoid(12),
      name: data.name ?? null,
      phone_number_id: data.phone_number_id ?? null,
      display_phone: data.display_phone,
      prefilled_message: data.prefilled_message ?? null,
      greeting_message: data.greeting_message ?? null,
      agent_name: data.agent_name ?? null,
      agent_avatar_color: data.agent_avatar_color || "#25D366",
      button_color: data.button_color || "#25D366",
      position: data.position,
      allowed_domains: (data.allowed_domains ?? []) as never,
      working_hours_json: (data.working_hours_json ?? undefined) as never,
    },
  })
  return created(widget)
})

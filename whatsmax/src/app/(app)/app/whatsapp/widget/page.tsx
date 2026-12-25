import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { WidgetClient } from "@/components/whatsapp/widget-client"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("whatsapp.widget_head_title") }
}

export default async function WidgetPage() {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const widgets = workspaceId
    ? await prisma.whatsappWidget.findMany({
        where: { workspace_id: workspaceId },
        orderBy: { id: "desc" },
      })
    : []
  return (
    <WidgetClient
      appUrl={env.appUrl}
      widgets={widgets.map((w) => ({
        id: w.id,
        name: w.name,
        widget_key: w.widget_key,
        display_phone: w.display_phone,
        phone_number_id: w.phone_number_id,
        greeting_message: w.greeting_message,
        prefilled_message: w.prefilled_message,
        agent_name: w.agent_name,
        agent_avatar_color: w.agent_avatar_color,
        button_color: w.button_color,
        position: w.position,
        allowed_domains: Array.isArray(w.allowed_domains)
          ? (w.allowed_domains as unknown[]).map(String).filter(Boolean)
          : [],
        working_hours_json:
          w.working_hours_json &&
          typeof w.working_hours_json === "object" &&
          !Array.isArray(w.working_hours_json)
            ? (w.working_hours_json as Record<string, unknown>)
            : null,
      }))}
    />
  )
}

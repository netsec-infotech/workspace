import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { TemplateEditorClient } from "@/components/whatsapp/template-editor-client"
import { listTemplatePhoneNumbers } from "@/modules/whatsapp/services/templates"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("whatsapp.templates_new_head_title") }
}

/** Mirrors WhatsappTemplateController@create. */
export default async function TemplateCreatePage() {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const phoneNumbers = workspaceId ? await listTemplatePhoneNumbers(workspaceId) : []
  return <TemplateEditorClient template={null} phoneNumbers={phoneNumbers} />
}

import { notFound } from "next/navigation"
import { prisma } from "@/lib/db"
import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { TemplateEditorClient } from "@/components/whatsapp/template-editor-client"
import { listTemplatePhoneNumbers } from "@/modules/whatsapp/services/templates"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("whatsapp.templates_edit_head_title") }
}

type Params = Promise<{ id: string }>

/** Mirrors WhatsappTemplateController@edit. */
export default async function TemplateEditPage({ params }: { params: Params }) {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const id = Number((await params).id)
  if (!workspaceId || !Number.isInteger(id) || id <= 0) notFound()

  const template = await prisma.whatsappTemplate.findFirst({
    where: { id, workspace_id: workspaceId },
  })
  if (!template) notFound()

  const phoneNumbers = await listTemplatePhoneNumbers(workspaceId)
  // The template's WABA decides which number is pre-selected.
  const phone = phoneNumbers.find((p) => p.waba_id === template.waba_id)

  return (
    <TemplateEditorClient
      phoneNumbers={phoneNumbers}
      template={{
        id: template.id,
        name: template.name,
        language: template.language,
        category: template.category,
        status: template.status,
        rejection_reason: template.rejection_reason,
        phone_number_id: phone?.phone_number_id ?? null,
        components: Array.isArray(template.components) ? (template.components as never) : [],
      }}
    />
  )
}

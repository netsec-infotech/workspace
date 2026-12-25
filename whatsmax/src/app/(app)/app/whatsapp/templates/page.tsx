import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { TemplatesClient } from "@/components/whatsapp/templates-client"
import { listTemplatePhoneNumbers, listTemplates } from "@/modules/whatsapp/services/templates"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("whatsapp.templates_title") }
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ""

/** Mirrors WhatsappTemplateController@index (filters: status / search / phone_number_id). */
export default async function TemplatesPage({ searchParams }: { searchParams: SearchParams }) {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const sp = await searchParams
  const filters = {
    status: one(sp.status),
    search: one(sp.search),
    phone_number_id: one(sp.phone_number_id),
  }

  const phoneNumbers = workspaceId ? await listTemplatePhoneNumbers(workspaceId) : []
  const templates = workspaceId ? await listTemplates(workspaceId, filters, phoneNumbers) : []

  return (
    <TemplatesClient
      filters={filters}
      phoneNumbers={phoneNumbers}
      templates={templates.map((t) => ({
        id: t.id,
        name: t.name,
        language: t.language,
        category: t.category,
        status: t.status,
        rejection_reason: t.rejection_reason,
        components: Array.isArray(t.components) ? (t.components as never) : [],
      }))}
    />
  )
}

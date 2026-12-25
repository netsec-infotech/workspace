import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { SupportCreateForm } from "@/components/support/support-create-form"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("support_tickets.new_ticket_title") }
}

export default async function SupportCreatePage() {
  await requireUserPage()
  return <SupportCreateForm />
}

import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { listSmsProviders } from "@/modules/broadcasting/services/sms-provider-service"
import { SmsProvidersClient } from "@/components/broadcasting/sms-providers-client"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("sms.title") }
}

/** SmsProviderController::index — every supported gateway with masked credentials. */
export default async function SmsGatewaysPage() {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const providers = workspaceId ? await listSmsProviders(workspaceId) : []
  return <SmsProvidersClient providers={providers} />
}

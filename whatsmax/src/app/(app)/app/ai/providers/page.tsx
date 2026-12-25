import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { getT } from "@/lib/t"
import { ProvidersClient, type ProviderRow } from "@/components/ai/providers-client"
import { AI_PROVIDER_KEYS } from "@/components/ai/provider-keys"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("ai.providers_title") }
}

export default async function AiProvidersPage() {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()

  let rows: ProviderRow[] = AI_PROVIDER_KEYS.map((p) => ({
    provider: p,
    enabled: false,
    configured: false,
    default_model_chat: "",
  }))

  if (workspaceId) {
    const configs = await prisma.aiProviderConfig.findMany({
      where: { workspace_id: workspaceId },
    })
    const byProvider = new Map(configs.map((c) => [c.provider, c]))
    rows = AI_PROVIDER_KEYS.map((p) => {
      const c = byProvider.get(p)
      return {
        provider: p,
        enabled: c?.enabled ?? false,
        configured: Boolean(c?.credentials),
        default_model_chat: c?.default_model_chat ?? "",
      }
    })
  }

  return <ProvidersClient providers={rows} />
}

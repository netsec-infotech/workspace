import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { serializeConfig } from "@/modules/integrations/config-service"
import { IntegrationsClient } from "@/components/admin/config/integrations-client"

export const metadata = { title: "Integrations" }

export default async function IntegrationsPage() {
  await requirePermissionPage("manage_integrations")

  const rows = await prisma.integrationConfig.findMany({
    orderBy: [{ provider: "asc" }, { mode: "asc" }],
  })

  return (
    <IntegrationsClient
      integrations={rows.map(serializeConfig)}
      appUrl={env.appUrl.replace(/\/+$/, "")}
    />
  )
}

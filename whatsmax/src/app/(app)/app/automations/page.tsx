import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { listAutomations } from "@/modules/automation/services/automation-service"
import { AutomationsClient, type AutomationRow } from "@/components/automation/automations-client"
import { normalizeTriggerType } from "@/modules/automation/trigger-types"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("automation.title") }
}

export default async function AutomationsPage() {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()

  const automations = workspaceId ? await listAutomations(workspaceId) : []

  const rows: AutomationRow[] = automations.map((a) => {
    const nodes = Array.isArray(a.nodes) ? a.nodes : []
    const steps = nodes.filter(
      (n) => (n as { type?: string } | null)?.type !== "trigger"
    ).length
    return {
      uuid: a.uuid,
      name: a.name,
      status: a.status,
      trigger_type: normalizeTriggerType(a.trigger_type),
      run_count: a._count.runs > a.run_count ? a._count.runs : a.run_count,
      steps,
      updated_at: a.updated_at.toISOString(),
    }
  })

  return <AutomationsClient automations={rows} />
}

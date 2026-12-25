import { notFound } from "next/navigation"
import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { demoName } from "@/lib/demo"
import { getAutomation, listRuns } from "@/modules/automation/services/automation-service"
import { RunsClient, type RunRow } from "@/components/automation/runs-client"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("automation.runs") }
}

export default async function AutomationRunsPage({
  params,
}: {
  params: Promise<{ uuid: string }>
}) {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const { uuid } = await params
  if (!workspaceId) notFound()
  const { t } = await getT()

  let automation
  try {
    automation = await getAutomation(workspaceId, uuid)
  } catch {
    notFound()
  }

  const rawRuns = await listRuns(workspaceId, uuid)

  const runs: RunRow[] = rawRuns.map((r) => {
    const name = r.contact
      ? [r.contact.first_name, r.contact.last_name].filter(Boolean).join(" ") ||
        t("automation.contact_fallback")
      : null
    return {
      id: r.id,
      status: r.status,
      error: r.error,
      started_at: r.started_at?.toISOString() ?? null,
      completed_at: r.completed_at?.toISOString() ?? null,
      created_at: r.created_at.toISOString(),
      contact: r.contact ? { uuid: r.contact.uuid, name: demoName(name) } : null,
      logs: r.logs,
    }
  })

  return (
    <RunsClient
      automationUuid={automation.uuid}
      automationName={automation.name}
      runs={runs}
    />
  )
}

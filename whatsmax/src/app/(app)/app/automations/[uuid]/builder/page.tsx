import { notFound } from "next/navigation"
import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { env } from "@/lib/env"
import { normalizeTriggerType } from "@/modules/automation/trigger-types"
import {
  getAutomation,
  builderResources,
} from "@/modules/automation/services/automation-service"
import {
  BuilderClient,
  type BuilderAutomation,
  type FlowNode,
  type FlowEdge,
} from "@/components/automation/builder-client"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("automation.builder") }
}

export default async function AutomationBuilderPage({
  params,
}: {
  params: Promise<{ uuid: string }>
}) {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const { uuid } = await params
  if (!workspaceId) notFound()

  let automation
  try {
    automation = await getAutomation(workspaceId, uuid)
  } catch {
    notFound()
  }

  // Reference data for the node config dropdowns (templates, campaigns,
  // chatbots, sub-flows, agents, stores) + connected-integration flags.
  const resources = await builderResources(workspaceId, automation.id)

  const data: BuilderAutomation = {
    uuid: automation.uuid,
    name: automation.name,
    status: automation.status,
    // A Laravel-imported row stores the dotted name ("message.received"); the
    // builder speaks the port's underscored values, and saves them back.
    trigger_type: normalizeTriggerType(automation.trigger_type),
    trigger_config: (automation.trigger_config as Record<string, unknown> | null) ?? {},
    trigger_token: automation.trigger_token,
    nodes: (automation.nodes as unknown as FlowNode[] | null) ?? [],
    edges: (automation.edges as unknown as FlowEdge[] | null) ?? [],
  }

  return <BuilderClient automation={data} appUrl={env.appUrl} resources={resources} />
}

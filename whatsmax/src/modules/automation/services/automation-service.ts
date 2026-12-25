import { randomUUID } from "crypto"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { randomToken } from "@/lib/crypto"
import { mergeWebhookConfig, sanitizeTriggerConfig } from "../webhook-config"
import { notFound } from "@/lib/api"
import { resolveGoogleWorkspace } from "@/modules/integrations/credential-resolver"

/**
 * Automation persistence service — the Next.js equivalent of Laravel's
 * AutomationController + Automation model. Handles CRUD for automations and
 * reading their runs. Runtime execution lives in ./engine.ts + ./node-executors.ts
 * (run creation always goes through the engine's guarded triggerForContact).
 */

type AutomationStatus = "active" | "paused" | "draft"

export interface AutomationNode {
  id: string
  type: string
  position?: { x: number; y: number }
  config?: Record<string, unknown>
}

export interface AutomationEdge {
  id?: string
  from: string
  to: string
  branch?: string | null
}

/** Default starter graph for a brand-new draft (a single trigger node). */
function starterNodes(): AutomationNode[] {
  return [{ id: "trigger-1", type: "trigger", position: { x: 250, y: 40 }, config: {} }]
}

/**
 * Strip the webhook signing secret out of trigger_config. Every read path that
 * can reach a browser goes through this — the secret is write-only from the
 * UI's point of view (see ../webhook-config.ts).
 */
function withSafeTriggerConfig<T extends { trigger_config: Prisma.JsonValue }>(row: T): T {
  return { ...row, trigger_config: sanitizeTriggerConfig(row.trigger_config) as Prisma.JsonValue }
}

export async function listAutomations(workspaceId: number) {
  const rows = await prisma.automation.findMany({
    where: { workspace_id: workspaceId },
    orderBy: { id: "desc" },
    include: { _count: { select: { runs: true } } },
  })
  return rows.map(withSafeTriggerConfig)
}

/**
 * Raw row, signing secret included — for server-side callers only
 * (update merges, the webhook intake). Anything that serialises an automation
 * to a client must use getAutomation instead.
 */
export async function getAutomationRaw(workspaceId: number, uuid: string) {
  const automation = await prisma.automation.findFirst({
    where: { uuid, workspace_id: workspaceId },
  })
  if (!automation) throw notFound("Automation not found.")
  return automation
}

export async function getAutomation(workspaceId: number, uuid: string) {
  return withSafeTriggerConfig(await getAutomationRaw(workspaceId, uuid))
}

export async function createAutomation(
  workspaceId: number,
  data: { name: string; trigger_type?: string | null }
) {
  return prisma.automation.create({
    data: {
      uuid: randomUUID(),
      workspace_id: workspaceId,
      name: data.name,
      status: "draft",
      trigger_type: data.trigger_type ?? null,
      trigger_config: {} as Prisma.InputJsonValue,
      nodes: starterNodes() as unknown as Prisma.InputJsonValue,
      edges: [] as unknown as Prisma.InputJsonValue,
    },
  })
}

/* ─── Builder reference data ──────────────────────────────────── */

export interface BuilderResources {
  templates: { name: string; language: string; status: string; components: unknown }[]
  campaigns: { id: number; name: string }[]
  chatbots: { id: number; name: string }[]
  subflows: { uuid: string; name: string; status: string }[]
  agents: { id: number; name: string | null }[]
  stores: { id: number; platform: string; name: string | null }[]
  integrations: { google: boolean }
}

/**
 * Reference data the builder needs to populate node config dropdowns
 * (templates, campaigns, chatbots, sub-flows, agents, stores) plus a map of
 * which optional integrations are connected. Ports
 * AutomationController::builderResources().
 */
/**
 * Laravel: `orderByRaw("status = 'APPROVED' desc")->orderBy('name')`. Prisma
 * sorts an enum column by declaration order (PENDING first), so the approved
 * bucket is lifted in memory; both buckets keep their name order.
 */
export function approvedFirst<T extends { status: unknown }>(rows: T[]): T[] {
  const isApproved = (r: T) => String(r.status).toUpperCase() === "APPROVED"
  return [...rows.filter(isApproved), ...rows.filter((r) => !isApproved(r))]
}

export async function builderResources(
  workspaceId: number,
  currentAutomationId: number
): Promise<BuilderResources> {
  const [templates, campaigns, chatbots, subflows, members, stores, google] = await Promise.all([
    // Approved first so the picker leads with usable templates; the rest are
    // still listed but flagged in the UI.
    prisma.whatsappTemplate.findMany({
      where: { workspace_id: workspaceId },
      select: { name: true, language: true, status: true, components: true },
      orderBy: { name: "asc" },
    }),
    prisma.campaign.findMany({
      where: { workspace_id: workspaceId },
      select: { id: true, name: true },
      orderBy: { id: "desc" },
      take: 100,
    }),
    prisma.aiChatbot.findMany({
      where: { workspace_id: workspaceId, enabled: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.automation.findMany({
      where: { workspace_id: workspaceId, id: { not: currentAutomationId } },
      select: { uuid: true, name: true, status: true },
      orderBy: { name: "asc" },
    }),
    prisma.workspaceUser.findMany({
      where: { workspace_id: workspaceId },
      include: { user: { select: { id: true, name: true } } },
      orderBy: { id: "asc" },
    }),
    prisma.ecommerceStore.findMany({
      where: { workspace_id: workspaceId },
      select: { id: true, platform: true, name: true },
      orderBy: { id: "asc" },
    }),
    resolveGoogleWorkspace(),
  ])

  return {
    templates: approvedFirst(templates).map((t) => ({
      name: t.name,
      language: t.language,
      status: String(t.status),
      components: t.components,
    })),
    campaigns,
    chatbots,
    subflows: subflows.map((s) => ({ uuid: s.uuid, name: s.name, status: String(s.status) })),
    agents: members.map((m) => ({ id: m.user.id, name: m.user.name })),
    stores,
    integrations: { google: Boolean(google) },
  }
}

export interface UpdateAutomationInput {
  name?: string
  status?: AutomationStatus
  trigger_type?: string | null
  trigger_config?: Record<string, unknown> | null
  nodes?: AutomationNode[]
  edges?: AutomationEdge[]
  /** Generate (or regenerate) the webhook trigger token. */
  generate_token?: boolean
  /**
   * Generate a signing secret for a "custom" webhook platform — the value the
   * user then pastes into the sending system. Returned once, in the clear, on
   * this response only; afterwards only `has_secret` is ever exposed.
   */
  generate_webhook_secret?: boolean
}

/** An updated automation, plus a freshly generated secret when one was asked for. */
export type UpdatedAutomation = Awaited<ReturnType<typeof getAutomation>> & {
  generated_webhook_secret?: string
}

export async function updateAutomation(
  workspaceId: number,
  uuid: string,
  input: UpdateAutomationInput
): Promise<UpdatedAutomation> {
  const automation = await getAutomationRaw(workspaceId, uuid)

  const data: Prisma.AutomationUpdateInput = {}
  if (input.name !== undefined) data.name = input.name
  if (input.status !== undefined) data.status = input.status
  if (input.trigger_type !== undefined) data.trigger_type = input.trigger_type

  let generatedSecret: string | undefined
  let triggerConfig =
    input.trigger_config !== undefined
      ? // The browser never holds the signing secret, so a plain save must not
        // wipe it: the stored ciphertext is folded back in here.
        mergeWebhookConfig(automation.trigger_config, input.trigger_config ?? {})
      : undefined

  if (input.generate_webhook_secret) {
    generatedSecret = randomToken(24)
    const base = triggerConfig ?? (automation.trigger_config as Record<string, unknown> | null) ?? {}
    triggerConfig = mergeWebhookConfig(automation.trigger_config, {
      ...base,
      webhook: { ...(base.webhook as Record<string, unknown> | undefined), secret: generatedSecret },
    })
  }

  if (triggerConfig !== undefined) {
    data.trigger_config = triggerConfig as Prisma.InputJsonValue
  }
  if (input.nodes !== undefined) {
    data.nodes = input.nodes as unknown as Prisma.InputJsonValue
  }
  if (input.edges !== undefined) {
    data.edges = input.edges as unknown as Prisma.InputJsonValue
  }
  if (input.generate_token && !automation.trigger_token) {
    data.trigger_token = randomToken(24)
  } else if (input.generate_token) {
    data.trigger_token = randomToken(24)
  }

  const updated = await prisma.automation.update({
    where: { id: automation.id },
    data,
  })

  const safe: UpdatedAutomation = withSafeTriggerConfig(updated)
  if (generatedSecret) safe.generated_webhook_secret = generatedSecret
  return safe
}

export async function deleteAutomation(workspaceId: number, uuid: string) {
  const automation = await getAutomationRaw(workspaceId, uuid)
  await prisma.automation.delete({ where: { id: automation.id } })
}

export interface RunWithContact {
  id: number
  status: string
  error: string | null
  started_at: Date | null
  completed_at: Date | null
  created_at: Date
  contact: { uuid: string; first_name: string | null; last_name: string | null } | null
  logs: {
    id: number
    node_id: string | null
    node_type: string | null
    result: string
    message: string | null
  }[]
}

export async function listRuns(workspaceId: number, uuid: string): Promise<RunWithContact[]> {
  const automation = await getAutomationRaw(workspaceId, uuid)
  const runs = await prisma.automationRun.findMany({
    where: { automation_id: automation.id },
    orderBy: { id: "desc" },
    take: 50,
    include: { logs: { orderBy: { id: "asc" } } },
  })

  // AutomationRun has no `contact` Prisma relation, only a contact_id scalar —
  // resolve the (workspace-scoped) contacts in one query and stitch them in.
  const contactIds = [...new Set(runs.map((r) => r.contact_id).filter((id): id is number => id != null))]
  const contacts = contactIds.length
    ? await prisma.contact.findMany({
        where: { id: { in: contactIds }, workspace_id: workspaceId },
        select: { id: true, uuid: true, first_name: true, last_name: true },
      })
    : []
  const byId = new Map(contacts.map((c) => [c.id, c]))

  return runs.map((r) => {
    const c = r.contact_id != null ? byId.get(r.contact_id) : null
    return {
      id: r.id,
      status: r.status,
      error: r.error,
      started_at: r.started_at,
      completed_at: r.completed_at,
      created_at: r.created_at,
      contact: c ? { uuid: c.uuid, first_name: c.first_name, last_name: c.last_name } : null,
      logs: r.logs.map((l) => ({
        id: l.id,
        node_id: l.node_id,
        node_type: l.node_type,
        result: l.result,
        message: l.message,
      })),
    }
  })
}

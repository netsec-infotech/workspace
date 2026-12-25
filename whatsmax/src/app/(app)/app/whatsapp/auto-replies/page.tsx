import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { AutoRepliesClient } from "@/components/whatsapp/auto-replies-client"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("whatsapp.auto_replies_head_title") }
}

export default async function AutoRepliesPage() {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const [replies, templates] = workspaceId
    ? await Promise.all([
        // priority ASC = the order the engine evaluates rules in
        // (WhatsappAutoReplyController@index `orderBy('priority')`).
        prisma.whatsappAutoReply.findMany({
          where: { workspace_id: workspaceId },
          orderBy: [{ priority: "asc" }, { id: "asc" }],
        }),
        prisma.whatsappTemplate.findMany({
          where: { workspace_id: workspaceId, status: "APPROVED" },
          select: { name: true, language: true },
          orderBy: { name: "asc" },
        }),
      ])
    : [[], []]
  return (
    <AutoRepliesClient
      templates={templates}
      replies={replies.map((r) => ({
        id: r.id,
        trigger_type: r.trigger_type,
        match_mode: r.match_mode,
        keywords: Array.isArray(r.keywords) ? (r.keywords as unknown[]).map(String) : [],
        schedule_json:
          r.schedule_json && typeof r.schedule_json === "object" && !Array.isArray(r.schedule_json)
            ? (r.schedule_json as Record<string, unknown>)
            : null,
        response_kind: r.response_kind,
        payload_json:
          r.payload_json && typeof r.payload_json === "object" && !Array.isArray(r.payload_json)
            ? (r.payload_json as Record<string, unknown>)
            : {},
        enabled: r.enabled,
        priority: r.priority,
      }))}
    />
  )
}

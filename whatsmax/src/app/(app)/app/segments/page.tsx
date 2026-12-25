import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { prisma } from "@/lib/db"
import { SegmentsClient } from "@/components/segments/segments-client"
import type { SegmentLike } from "@/components/segments/segment-form-dialog"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("contacts_page.segments") }
}

export default async function SegmentsPage() {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()

  const segments = workspaceId
    ? await prisma.segment.findMany({
        where: { workspace_id: workspaceId },
        // SegmentController::index → latest()
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
      })
    : []

  const data = segments.map((s) => ({
    id: s.id,
    name: s.name,
    type: s.type,
    contact_count: s.contact_count,
    rules_json: s.rules_json as SegmentLike["rules_json"],
  }))

  return <SegmentsClient segments={data as never} />
}

import { requirePermissionPage } from "@/lib/rbac"
import { listAuditLogs } from "@/app/api/admin/audit-log/route"
import { AuditLogTable } from "@/components/admin/system/audit-log-table"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("admin.audit_log") }
}

export default async function AdminAuditLogPage() {
  await requirePermissionPage("view_settings")
  const initial = await listAuditLogs({ page: 1, perPage: 30 })
  return <AuditLogTable initial={initial} />
}

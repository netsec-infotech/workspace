import { requireAdminPage } from "@/lib/session"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { RangeFilter } from "@/components/dashboard/range-filter"
import { parseRange } from "@/components/dashboard/range"
import { AdminDashboard, AdminWarnings } from "@/components/admin/dashboard/admin-dashboard"
import { getAdminDashboard } from "@/modules/analytics/admin-analytics"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("admin.dashboard") }
}

/** Mirrors Laravel's `Admin\DashboardController` → `Pages/Admin/Dashboard.jsx`. */
export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string | string[] }>
}) {
  const admin = await requireAdminPage()
  const { range: rawRange } = await searchParams
  const range = parseRange(Array.isArray(rawRange) ? rawRange[0] : rawRange)
  const data = await getAdminDashboard(range)
  const { t } = await getT()

  return (
    <div className="space-y-6">
      <AdminWarnings warnings={data.warnings} />

      <PageHeader
        title={t("admin.dashboard")}
        description={`${t("admin.dashboard_overview")} ${t("admin.signed_in_as", { name: admin.name })}`}
      >
        <RangeFilter value={range} />
      </PageHeader>

      <PageOverview
        feature="admin-clients"
        title={t("admin.overview_title")}
        description={t("admin.overview_desc")}
        steps={[t("admin.overview_step_1"), t("admin.overview_step_2"), t("admin.overview_step_3")]}
      />

      <AdminDashboard data={data} />
    </div>
  )
}

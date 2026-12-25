import { requireAdminPage } from "@/lib/session"
import { DashboardShell } from "@/components/layouts/dashboard-shell"
import { SurfaceTheme } from "@/components/layouts/surface-theme"
import { GlobalSearch } from "@/components/admin/system/global-search"
import { getBranding } from "@/lib/branding"
import { adminPermissionKeys } from "@/lib/rbac"
import { isLandingEnabled } from "@/modules/marketing/landing-service"

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdminPage()
  const branding = await getBranding()
  // Topbar.jsx hides the link out to the site when the landing page is off.
  const landingEnabled = await isLandingEnabled()
  // Sidebar is filtered by permission, as in Laravel's AdminLayout.jsx.
  const permissions = [...(await adminPermissionKeys(admin.id))]
  return (
    <DashboardShell
      area="admin"
      brandName={branding.appName}
      brandLogoUrl={branding.logoUrl}
      brandIconUrl={branding.faviconUrl}
      user={{ name: admin.name, email: admin.email }}
      className="admin-surface"
      permissions={permissions}
      visitWebsite={landingEnabled}
      // In the topbar rather than above the page: search is chrome, and a row
      // of its own pushed every admin page heading down by its height.
      topbarExtra={<GlobalSearch />}
    >
      <SurfaceTheme name="admin-surface" />
      {children}
    </DashboardShell>
  )
}

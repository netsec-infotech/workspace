import { requirePermissionPage } from "@/lib/rbac"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import { readLandingSettings } from "@/modules/marketing/landing-service"
import { LandingPageForm } from "@/components/admin/content/landing-page-form"

export const metadata = { title: "Site content" }

/** Mirrors LandingPageController@index → Pages/Admin/LandingPage/Index.jsx. */
export default async function AdminLandingPage() {
  await requirePermissionPage("view_settings")
  const settings = await readLandingSettings()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Site content"
        description="Edit every section of the public marketing site: navbar, SEO, the home page sections, and the About and Integrations pages."
      />

      <PageOverview feature="admin-landing-page" />
      <LandingPageForm initial={settings} />
    </div>
  )
}

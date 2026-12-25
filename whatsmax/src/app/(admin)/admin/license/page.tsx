import { requirePermissionPage } from "@/lib/rbac"
import { status } from "@/modules/license/license-manager"
import { LicenseManagerClient } from "@/components/admin/system/license-manager"
import { getT } from "@/lib/t"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("license.title") }
}

export default async function AdminLicensePage() {
  await requirePermissionPage("view_settings")
  const initial = await status()
  return <LicenseManagerClient initial={initial} />
}

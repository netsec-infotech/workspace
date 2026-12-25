import { redirect } from "next/navigation"
import { AuthPanel } from "@/components/auth/auth-panel"
import { LicenseActivateForm } from "@/components/auth/license-activate-form"
import { getT } from "@/lib/t"
import * as license from "@/modules/license/license-manager"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("license.activate_license") }
}
export const dynamic = "force-dynamic"

/**
 * Standalone (guest) license re-activation page — mirrors LicenseController::show.
 * `ensureLicensed()` sends an unlicensed admin panel here; once a valid license
 * is on file the operator is sent back to sign in.
 */
export default async function LicensePage() {
  if (!license.enabled()) redirect("/login")

  const status = await license.verify()
  if (status.ok) redirect("/login")
  const { t } = await getT()

  return (
    <AuthPanel title={t("license.activate_title")} description={t("license.activate_subtitle")}>
      <LicenseActivateForm
        reason={status.message ?? null}
        verifyType={license.defaultVerifyType()}
        verifyTypes={license.verifyTypes()}
      />
    </AuthPanel>
  )
}

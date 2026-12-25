import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { getWorkspaceId } from "@/lib/tenancy"
import { OnboardingClient } from "@/components/onboarding/onboarding-client"
import { getOnboardingProgress } from "@/modules/shared/services/onboarding"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("onboarding.title") }
}

/** Onboarding wizard (mirrors Client/OnboardingController@show). */
export default async function OnboardingPage() {
  const user = await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const progress = await getOnboardingProgress(user, workspaceId)

  return (
    <OnboardingClient steps={progress.steps} emailVerified={user.email_verified_at !== null} />
  )
}

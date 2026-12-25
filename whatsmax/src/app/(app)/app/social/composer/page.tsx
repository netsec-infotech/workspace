import { getT } from "@/lib/t"
import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { resolveTimezone } from "@/lib/format-tz"
import { listAccounts } from "@/modules/social/services/social-service"
import { ComposerForm, type ComposerAccount } from "@/components/social/composer-form"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("social.composer_head") }
}

export default async function SocialComposerPage() {
  const user = await requireUserPage()
  const workspaceId = await getWorkspaceId()

  const accounts: ComposerAccount[] = workspaceId
    ? (await listAccounts(workspaceId, true)).map((a) => ({
        id: a.id,
        network: a.network,
        name: a.name,
        picture_url: a.picture_url,
      }))
    : []

  return <ComposerForm accounts={accounts} userTimezone={resolveTimezone(user.timezone)} />
}

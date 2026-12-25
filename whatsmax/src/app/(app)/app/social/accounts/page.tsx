import { getT } from "@/lib/t"
import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { listAccounts } from "@/modules/social/services/social-service"
import { AccountsClient, type SocialAccountRow } from "@/components/social/accounts-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("social.accounts_title") }
}

export default async function SocialAccountsPage() {
  await requireUserPage()
  const workspaceId = await getWorkspaceId()

  const accounts: SocialAccountRow[] = workspaceId
    ? (await listAccounts(workspaceId)).map((a) => ({
        id: a.id,
        network: a.network,
        account_id: a.account_id,
        name: a.name,
        picture_url: a.picture_url,
        active: a.active,
        token_expires_at: a.token_expires_at ? a.token_expires_at.toISOString() : null,
        needs_reconnect: a.needs_reconnect,
      }))
    : []

  return <AccountsClient accounts={accounts} />
}

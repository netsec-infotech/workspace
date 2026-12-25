import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { getWorkspaceId } from "@/lib/tenancy"
import { EmptyState } from "@/components/empty-state"
import { Settings } from "lucide-react"
import { SettingsClient } from "@/components/account/settings-client"
import { loadSettings } from "@/modules/shared/services/client-settings"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("settings.page_title") }
}

/** Settings index (mirrors Client/SettingsController@index). */
export default async function SettingsPage() {
  const { t } = await getT()
  const user = await requireUserPage()
  const workspaceId = await getWorkspaceId()

  if (!workspaceId) {
    return (
      <EmptyState
        icon={Settings}
        title={t("client.no_workspace_title")}
        description={t("settings.no_workspace_desc")}
      />
    )
  }

  const settings = await loadSettings(user, workspaceId)
  if (!settings.workspace) {
    return (
      <EmptyState
        icon={Settings}
        title={t("settings.workspace_not_found")}
        description={t("settings.workspace_not_found_desc")}
      />
    )
  }

  return (
    <SettingsClient
      workspace={settings.workspace}
      preferences={settings.preferences}
      client={settings.client}
      canManage={settings.can_manage}
      digestEnabled={settings.digest_enabled}
      locales={settings.locales}
      currencies={settings.currencies}
    />
  )
}

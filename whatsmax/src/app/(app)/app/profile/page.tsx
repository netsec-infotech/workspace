import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { prisma } from "@/lib/db"
import { ProfileClient } from "@/components/account/profile-client"
import { publicUrl } from "@/lib/storage-manager"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("profile.edit") }
}

export default async function ProfilePage() {
  const user = await requireUserPage()

  // Stored avatars need a backend-resolved URL; social-login avatars are
  // already absolute.
  const avatarUrl = user.avatar
    ? user.avatar.startsWith("http")
      ? user.avatar
      : await publicUrl(user.avatar)
    : null

  const locales = await prisma.locale.findMany({
    where: { enabled: true },
    orderBy: [{ is_default: "desc" }, { sort_order: "asc" }],
    select: { code: true, name: true },
  })

  return (
    <ProfileClient
      user={{
        name: user.name,
        email: user.email,
        locale: user.locale,
        timezone: user.timezone,
        avatar_url: avatarUrl,
        theme: user.theme,
        two_factor_enabled: Boolean(user.two_factor_confirmed_at),
        created_at: user.created_at.toISOString(),
      }}
      locales={locales.length ? locales : [{ code: "en", name: "English" }]}
    />
  )
}

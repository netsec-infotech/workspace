import { notFound, redirect } from "next/navigation"
import { getT } from "@/lib/t"
import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { resolveTimezone } from "@/lib/format-tz"
import { listAccounts, findPost } from "@/modules/social/services/social-service"
import {
  ComposerForm,
  type ComposerAccount,
  type ComposerPost,
} from "@/components/social/composer-form"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("social.edit_post_head") }
}

type Props = { params: Promise<{ id: string }> }

export default async function SocialPostEditPage({ params }: Props) {
  const user = await requireUserPage()
  const workspaceId = await getWorkspaceId()
  if (!workspaceId) notFound()

  const { id } = await params

  let raw
  try {
    raw = await findPost(workspaceId, Number(id))
  } catch {
    notFound()
  }

  // Published / publishing posts cannot be edited.
  if (raw.status === "published" || raw.status === "publishing") {
    redirect("/app/social/posts")
  }

  const accounts: ComposerAccount[] = (await listAccounts(workspaceId, true)).map((a) => ({
    id: a.id,
    network: a.network,
    name: a.name,
    picture_url: a.picture_url,
  }))

  const post: ComposerPost = {
    id: raw.id,
    title: raw.title,
    body: raw.body ?? "",
    media_urls: ((raw.media_urls as unknown as string[]) ?? []).filter(Boolean),
    target_accounts: ((raw.target_accounts as unknown as number[]) ?? []).map((n) => Number(n)),
    scheduled_at: raw.scheduled_at ? raw.scheduled_at.toISOString() : null,
    timezone: raw.timezone,
    status: raw.status,
  }

  return (
    <ComposerForm accounts={accounts} post={post} userTimezone={resolveTimezone(user.timezone)} />
  )
}

import { getT } from "@/lib/t"
import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { resolveTimezone } from "@/lib/format-tz"
import { listAccounts, listPosts } from "@/modules/social/services/social-service"
import { PostsClient, type SocialPostRow } from "@/components/social/posts-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("social.posts_head") }
}

export default async function SocialPostsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; network?: string; page?: string }>
}) {
  const user = await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const sp = await searchParams
  const page = Number(sp.page ?? "1") || 1
  const userTimezone = resolveTimezone(user.timezone)

  if (!workspaceId) {
    return (
      <PostsClient
        posts={[]}
        accounts={[]}
        total={0}
        page={1}
        lastPage={1}
        filters={{}}
        userTimezone={userTimezone}
      />
    )
  }

  // SocialPostController@index: active accounts only, for pills + filters.
  const [result, accounts] = await Promise.all([
    listPosts(workspaceId, { status: sp.status, network: sp.network, page }),
    listAccounts(workspaceId, true),
  ])

  const posts: SocialPostRow[] = result.data.map((p) => ({
    id: p.id,
    title: p.title,
    body: p.body ?? "",
    status: p.status,
    scheduled_at: p.scheduled_at ? p.scheduled_at.toISOString() : null,
    published_at: p.published_at ? p.published_at.toISOString() : null,
    created_at: p.created_at.toISOString(),
    timezone: p.timezone,
    media_urls: ((p.media_urls as unknown as unknown[]) ?? []).map(String).filter(Boolean),
    target_accounts: ((p.target_accounts as unknown as unknown[]) ?? []).map(Number),
    publish_results: (p.publish_results as SocialPostRow["publish_results"]) ?? null,
    post_url: p.post_url,
  }))

  return (
    <PostsClient
      posts={posts}
      accounts={accounts.map((a) => ({
        id: a.id,
        network: a.network,
        name: a.name,
        picture_url: a.picture_url,
      }))}
      total={result.total}
      page={result.page}
      lastPage={result.lastPage}
      filters={{ status: sp.status, network: sp.network }}
      userTimezone={userTimezone}
    />
  )
}

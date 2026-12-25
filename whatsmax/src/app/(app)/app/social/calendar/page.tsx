import { getT } from "@/lib/t"
import { requireUserPage } from "@/lib/session"
import { getWorkspaceId } from "@/lib/tenancy"
import { resolveTimezone } from "@/lib/format-tz"
import { listAccounts, listScheduledBetween } from "@/modules/social/services/social-service"
import { currentMonthInTz, monthBoundsUtc } from "@/modules/social/tz"
import { CalendarClient, type CalendarPost } from "@/components/social/calendar-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("social.calendar_head") }
}

/**
 * Port of SocialPostController@calendar: month bounds are built in the user's
 * timezone, then converted to UTC; status / account_id / network filters.
 */
export default async function SocialCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; status?: string; account_id?: string; network?: string }>
}) {
  const user = await requireUserPage()
  const workspaceId = await getWorkspaceId()
  const sp = await searchParams
  const userTimezone = resolveTimezone(user.timezone)

  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month ?? "")
    ? sp.month!
    : currentMonthInTz(userTimezone)
  const { start, end } = monthBoundsUtc(month, userTimezone)

  const filters = {
    status: sp.status || undefined,
    account_id: /^\d+$/.test(sp.account_id ?? "") ? Number(sp.account_id) : undefined,
    network: sp.network || undefined,
  }

  let posts: CalendarPost[] = []
  let accounts: CalendarClientAccount[] = []
  if (workspaceId) {
    const [rows, active] = await Promise.all([
      listScheduledBetween(workspaceId, start, end, filters),
      listAccounts(workspaceId, true),
    ])
    accounts = active.map((a) => ({
      id: a.id,
      network: a.network,
      name: a.name,
      picture_url: a.picture_url,
    }))
    const networkById = new Map(accounts.map((a) => [a.id, a.network]))

    posts = rows.map((p) => {
      const targetIds = ((p.target_accounts as unknown as unknown[]) ?? []).map((n) => Number(n))
      const networks = [
        ...new Set(targetIds.map((id) => networkById.get(id)).filter((n): n is string => !!n)),
      ]
      return {
        id: p.id,
        title: p.title,
        body: p.body ?? "",
        status: p.status,
        scheduled_at: p.scheduled_at!.toISOString(),
        timezone: p.timezone,
        networks,
      }
    })
  }

  return (
    <CalendarClient
      posts={posts}
      accounts={accounts}
      month={month}
      filters={{
        status: filters.status,
        account_id: filters.account_id ? String(filters.account_id) : undefined,
        network: filters.network,
      }}
      userTimezone={userTimezone}
    />
  )
}

type CalendarClientAccount = {
  id: number
  network: string
  name: string | null
  picture_url: string | null
}

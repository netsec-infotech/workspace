import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { prisma } from "@/lib/db"
import { effectiveSubscription, listUserTransactions } from "@/modules/billing/service"
import {
  SubscriptionClient,
  type SubscriptionView,
  type PlanOption,
} from "@/components/billing/subscription-client"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("subscription.page_title") }
}

export default async function SubscriptionPage() {
  const user = await requireUserPage()
  const effective = await effectiveSubscription(user)

  let view: SubscriptionView | null = null
  let canCancel = false
  let canUpgrade = true

  if (effective) {
    const isClient = effective.kind === "client"
    const sub = effective.subscription
    const userSub = effective.kind === "user" ? effective.subscription : null

    canUpgrade = !isClient
    canCancel =
      !isClient && userSub !== null && ["active", "trialing"].includes(userSub.status)

    view = {
      plan: {
        id: effective.plan.id,
        name: effective.plan.name,
        slug: effective.plan.slug,
        trial_days: effective.plan.trial_days,
      },
      billing_cycle: userSub?.billing_cycle ?? null,
      status: sub.status ?? "active",
      renews_at: userSub?.renews_at?.toISOString() ?? null,
      ends_at:
        userSub?.ends_at?.toISOString() ??
        (effective.kind === "client" ? effective.subscription.ends_at?.toISOString() ?? null : null),
      trial_ends_at: userSub?.trial_ends_at?.toISOString() ?? null,
      gateway: userSub?.gateway ?? null,
      managed_by_admin: isClient,
    }
  }

  const plans = await prisma.plan.findMany({
    where: { enabled: true },
    orderBy: { sort_order: "asc" },
    select: { id: true, name: true },
  })
  const planOptions: PlanOption[] = plans.map((p) => ({ id: p.id, name: p.name }))

  // SubscriptionController::show → last 10 transactions with invoice links.
  const transactions = await listUserTransactions(user.id, 10)

  return (
    <SubscriptionClient
      subscription={view}
      canCancel={canCancel}
      canUpgrade={canUpgrade}
      plans={planOptions}
      transactions={transactions}
    />
  )
}

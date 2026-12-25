import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import { PlansClient, type PlanRow } from "@/components/admin/billing/plans-client"

export const metadata = { title: "Plans" }

export default async function AdminPlansPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>
}) {
  await requirePermissionPage("view_plans")
  const openId = Number((await searchParams).id)

  const [plans, currencies] = await Promise.all([
    prisma.plan.findMany({ orderBy: [{ sort_order: "asc" }, { id: "asc" }] }),
    prisma.currency.findMany({ orderBy: { code: "asc" } }),
  ])

  const rows: PlanRow[] = plans.map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    description: p.description,
    currency_code: p.currency_code,
    monthly_price_cents: p.monthly_price_cents ?? p.price_cents,
    yearly_price_cents: p.yearly_price_cents,
    trial_days: p.trial_days,
    stripe_monthly_id: p.stripe_monthly_id,
    stripe_yearly_id: p.stripe_yearly_id,
    features: Array.isArray(p.features) ? (p.features as string[]) : [],
    limits:
      p.limits && typeof p.limits === "object" && !Array.isArray(p.limits)
        ? (p.limits as Record<string, number | null>)
        : {},
    featured: p.featured,
    popular: p.popular,
    white_label_enabled: p.white_label_enabled,
    enabled: p.enabled,
    sort_order: p.sort_order,
  }))

  // ?id= (admin global search) opens that plan's edit dialog.
  return (
    <PlansClient
      plans={rows}
      initialEditId={Number.isInteger(openId) && openId > 0 ? openId : undefined}
      currencies={currencies.filter((c) => c.enabled !== false).map((c) => ({ code: c.code, symbol: c.symbol }))}
      defaultCurrency={currencies.find((c) => c.is_default)?.code ?? "USD"}
    />
  )
}

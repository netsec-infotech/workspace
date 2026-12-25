import { requirePermissionPage } from "@/lib/rbac"
import { prisma } from "@/lib/db"
import { COUPONS_PER_PAGE } from "@/app/api/admin/coupons/schema"
import { CouponsClient, type CouponRow } from "@/components/admin/billing/coupons-client"

export const metadata = { title: "Coupons" }

/** CouponController@index: 25 per page; plans feed the applies-to picker. */
export default async function AdminCouponsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  await requirePermissionPage("view_plans")
  const page = Math.max(1, Number((await searchParams).page ?? "1") || 1)

  const [total, coupons, plans] = await Promise.all([
    prisma.coupon.count(),
    prisma.coupon.findMany({
      orderBy: { created_at: "desc" },
      skip: (page - 1) * COUPONS_PER_PAGE,
      take: COUPONS_PER_PAGE,
    }),
    prisma.plan.findMany({ orderBy: [{ sort_order: "asc" }, { id: "asc" }], select: { id: true, name: true } }),
  ])

  const rows: CouponRow[] = coupons.map((c) => ({
    id: c.id,
    code: c.code,
    kind: c.kind,
    amount: c.amount,
    duration: c.duration,
    duration_in_months: c.duration_in_months,
    max_redemptions: c.max_redemptions,
    times_redeemed: c.times_redeemed,
    enabled: c.enabled,
    expires_at: c.expires_at ? c.expires_at.toISOString() : null,
    applies_to_plan_ids: Array.isArray(c.applies_to_plan_ids) ? (c.applies_to_plan_ids as unknown[]).map(Number) : [],
  }))

  return (
    <CouponsClient
      coupons={rows}
      plans={plans}
      total={total}
      page={page}
      lastPage={Math.max(1, Math.ceil(total / COUPONS_PER_PAGE))}
    />
  )
}

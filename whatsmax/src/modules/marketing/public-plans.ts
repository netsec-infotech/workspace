import { prisma } from "@/lib/db"
import type { PricingPlan } from "@/components/marketing/pricing-plans"

/**
 * Enabled plans for the public pricing surfaces — LandingController::plans().
 * Never throws: a missing table (pre-install crawl) yields an empty list.
 */
export async function getPublicPlans(): Promise<PricingPlan[]> {
  try {
    const plans = await prisma.plan.findMany({
      where: { enabled: true },
      orderBy: { sort_order: "asc" },
    })
    return plans.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description ?? "",
      currency: p.currency_code,
      monthlyCents: p.monthly_price_cents ?? p.price_cents,
      yearlyCents: p.yearly_price_cents ?? (p.monthly_price_cents ?? p.price_cents) * 12,
      features: Array.isArray(p.features) ? (p.features as string[]) : [],
      featured: p.featured || p.popular,
      trialDays: p.trial_days,
    }))
  } catch {
    return []
  }
}

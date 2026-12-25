import { prisma } from "@/lib/db"

/**
 * Effective-plan fallback — mirrors `Client::effectivePlan()`: when a client has
 * no admin-assigned ClientSubscription, use the plan of the newest active OR
 * trialing Subscription held by any of its users.
 */
export async function effectivePlanFallback(clientIds: number[]): Promise<Map<number, string>> {
  const out = new Map<number, string>()
  if (!clientIds.length) return out
  const subs = await prisma.subscription.findMany({
    where: { status: { in: ["active", "trialing"] }, user: { client_id: { in: clientIds } } },
    orderBy: { id: "desc" },
    select: { plan: { select: { name: true } }, user: { select: { client_id: true } } },
  })
  for (const s of subs) {
    const cid = s.user.client_id
    if (cid && s.plan && !out.has(cid)) out.set(cid, s.plan.name)
  }
  return out
}

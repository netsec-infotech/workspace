import { z } from "zod"
import { prisma } from "@/lib/db"
import { handler, parseQuery, ok, unauthorized } from "@/lib/api"
import { requireAdmin } from "@/lib/session"
import { adminPermissionKeys, hasPermission } from "@/lib/rbac"

/**
 * GET /api/admin/search?q= — global admin quick-search (Cmd+K) across navigation
 * pages, clients, users, plans and subscriptions. Port of AdminSearchController.
 */
const querySchema = z.object({ q: z.string().optional() })

interface SearchResult {
  type: "page" | "client" | "user" | "plan" | "subscription"
  label: string
  sub?: string
  href: string
  icon: string
}

/** Every target is a page that exists; `permission` mirrors src/config/nav.ts. */
const NAV_ITEMS: Array<{ label: string; href: string; icon: string; permission?: string | string[] }> = [
  { label: "Dashboard", href: "/admin", icon: "LayoutDashboard" },
  { label: "Clients", href: "/admin/clients", icon: "Building2", permission: "view_clients" },
  { label: "Subscriptions", href: "/admin/subscriptions", icon: "CreditCard", permission: "view_subscriptions" },
  { label: "Plans", href: "/admin/plans", icon: "Package", permission: "view_plans" },
  { label: "Coupons", href: "/admin/coupons", icon: "Ticket", permission: "view_plans" },
  { label: "Tax Rates", href: "/admin/tax-rates", icon: "Receipt", permission: "view_plans" },
  { label: "Payments", href: "/admin/payments", icon: "Receipt", permission: "view_payment_gateways" },
  { label: "Payment Gateways", href: "/admin/payment-gateways", icon: "CreditCard", permission: "view_payment_gateways" },
  { label: "Admin Settings", href: "/admin/settings", icon: "Settings", permission: "view_settings" },
  { label: "Landing Page", href: "/admin/landing-page", icon: "FileText", permission: "view_settings" },
  { label: "CMS Pages", href: "/admin/cms-pages", icon: "FileText", permission: "view_settings" },
  { label: "Email System", href: "/admin/email-system", icon: "FileText", permission: "view_email_settings" },
  { label: "Locales", href: "/admin/locales", icon: "Languages", permission: "view_languages" },
  { label: "Currencies", href: "/admin/currencies", icon: "Receipt", permission: "view_currencies" },
  { label: "Support", href: "/admin/support", icon: "LifeBuoy", permission: "view_settings" },
  { label: "Admin Users", href: "/admin/admins", icon: "Users", permission: "view_admins" },
  { label: "Roles & Permissions", href: "/admin/roles", icon: "Users", permission: ["view_admin_roles", "manage_admin_roles"] },
  { label: "Audit Log", href: "/admin/audit-log", icon: "FileText", permission: "view_settings" },
  { label: "License", href: "/admin/license", icon: "Settings", permission: "view_settings" },
  { label: "Queue", href: "/admin/queue", icon: "Settings", permission: "view_settings" },
  { label: "Cron", href: "/admin/cron", icon: "Settings", permission: "view_settings" },
]

/**
 * Login-only, like Laravel's `admin.search` route (no `permission:` middleware)
 * — but each result group is limited to what the admin may open, so the palette
 * never leaks tenant data to a role without `view_clients` / `view_plans` / ….
 */
export const GET = handler(async (req) => {
  const admin = await requireAdmin()
  if (admin.status !== "ACTIVE") throw unauthorized("Account is inactive.")
  const mine = await adminPermissionKeys(admin.id)
  const can = (key: string | string[]) => hasPermission(mine, key)

  const query = (parseQuery(req, querySchema).q ?? "").trim()
  if (query.length < 2) return ok({ results: [] })

  const lower = query.toLowerCase()
  const results: SearchResult[] = []

  // ── Navigation pages ──────────────────────────────────────────────────────
  for (const { permission, ...item } of NAV_ITEMS) {
    if (permission && !can(permission)) continue
    if (item.label.toLowerCase().includes(lower)) {
      results.push({ ...item, type: "page" })
    }
  }

  const person = { OR: [{ name: { contains: query } }, { email: { contains: query } }] }
  const [clients, users, plans, subscriptions] = await Promise.all([
    can("view_clients")
      ? prisma.client.findMany({ where: person, take: 5, select: { id: true, name: true, email: true } })
      : [],
    can("view_clients")
      ? prisma.user.findMany({
          where: person,
          take: 5,
          select: { id: true, name: true, email: true, client_id: true },
        })
      : [],
    can("view_plans")
      ? prisma.plan.findMany({
          where: { name: { contains: query } },
          take: 5,
          select: { id: true, name: true, monthly_price_cents: true, currency_code: true },
        })
      : [],
    can("view_subscriptions")
      ? prisma.subscription.findMany({
          where: { user: person },
          take: 5,
          include: { user: { select: { name: true } }, plan: { select: { name: true } } },
        })
      : [],
  ])

  for (const c of clients) {
    results.push({
      type: "client",
      label: c.name,
      sub: c.email ?? undefined,
      href: `/admin/clients?id=${c.id}`,
      icon: "Building2",
    })
  }
  for (const u of users) {
    // There is no standalone users screen: users are managed inside their
    // client (Manage Users modal), so the result opens that client.
    if (!u.client_id) continue
    results.push({
      type: "user",
      label: u.name,
      sub: u.email,
      href: `/admin/clients?id=${u.client_id}&users=1`,
      icon: "User",
    })
  }
  for (const p of plans) {
    results.push({
      type: "plan",
      label: p.name,
      sub: `${((p.monthly_price_cents ?? 0) / 100).toFixed(2)} ${p.currency_code}/mo`,
      href: `/admin/plans?id=${p.id}`,
      icon: "Package",
    })
  }
  for (const s of subscriptions) {
    results.push({
      type: "subscription",
      label: s.user?.name ?? "Subscription",
      sub: `${s.plan?.name ?? ""} · ${s.status}`,
      href: `/admin/subscriptions?id=${s.id}`,
      icon: "CreditCard",
    })
  }

  return ok({ results: results.slice(0, 15) })
})

import Link from "next/link"
import {
  ArrowRight,
  CreditCard,
  FileText,
  Layers,
  Settings,
  User,
  Users,
  type LucideIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/reports/status-badge"
import { getT } from "@/lib/t"
import { cn } from "@/lib/utils"

/**
 * Account-level widgets from Pages/client/Dashboard.jsx: current plan, team
 * seat usage, workspace count and the quick-links row. None of these are
 * scoped by the date-range filter, so the page renders them outside the
 * "Activity" band.
 */

export type CurrentPlan = {
  name: string
  /** `active`, or the raw subscription status when it is not. */
  status: string
  renewsAt: Date | null
  /** Plan assigned by the platform admin (ClientSubscription) — no self-service upgrade. */
  managedByAdmin: boolean
}

export async function PlanPanel({ plan, className }: { plan: CurrentPlan | null; className?: string }) {
  const { t } = await getT()
  return (
    <section
      aria-label={t("client.current_plan")}
      className={cn(
        "bg-card shadow-soft flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border px-4 py-3.5",
        className
      )}
    >
      <div className="min-w-0">
        <p className="text-muted-foreground text-sm">{t("client.current_plan")}</p>
        {plan ? (
          <>
            <p className="mt-1 flex flex-wrap items-center gap-2">
              <span className="truncate text-lg leading-7 font-semibold">{plan.name}</span>
              <StatusBadge status={plan.status} />
            </p>
            <p className="text-muted-foreground mt-0.5 text-xs">
              {plan.renewsAt
                ? `${plan.managedByAdmin ? t("client.ends") : t("client.renews")} ${plan.renewsAt.toLocaleDateString(undefined, {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                  })}`
                : t("dashboard.no_renewal_date")}
              {plan.managedByAdmin && ` · ${t("client.managed_by_admin")}`}
            </p>
          </>
        ) : (
          <p className="mt-1 text-lg leading-7 font-semibold">{t("client.no_plan")}</p>
        )}
      </div>
      {!plan?.managedByAdmin && (
        <Button asChild size="sm" variant={plan ? "outline" : "default"}>
          <Link href="/app/pricing">
            {plan ? t("client.upgrade_plan") : t("client.view_plans")}
            <ArrowRight className="ml-1.5 size-4" aria-hidden />
          </Link>
        </Button>
      )}
    </section>
  )
}

export async function UsagePanels({
  teamMembers,
  teamLimit,
  workspaces,
  className,
}: {
  teamMembers: number
  /** `limits.users` of the effective plan; null/0 = unlimited. */
  teamLimit: number | null
  workspaces: number
  className?: string
}) {
  const { t } = await getT()
  const limited = teamLimit !== null && teamLimit > 0
  const percent = limited ? Math.min(100, Math.round((teamMembers / teamLimit) * 100)) : null
  const full = percent !== null && percent >= 100

  return (
    <div className={cn("grid gap-4 sm:grid-cols-2", className)}>
      <UsageTile
        icon={Users}
        title={t("client.team_members")}
        value={limited ? `${teamMembers.toLocaleString()} / ${teamLimit.toLocaleString()}` : teamMembers.toLocaleString()}
        href="/app/team"
        action={t("client.manage_team")}
      >
        {percent !== null && (
          <div
            className="bg-muted mt-2 h-1.5 overflow-hidden rounded-full"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-label={t("dashboard.seats_used")}
          >
            <div
              className={cn("h-full rounded-full", full ? "bg-destructive" : "bg-brand")}
              style={{ width: `${percent}%` }}
            />
          </div>
        )}
      </UsageTile>
      <UsageTile
        icon={Layers}
        title={t("client.workspaces")}
        value={workspaces.toLocaleString()}
        href="/app/workspaces"
        action={t("client.manage_workspaces")}
      />
    </div>
  )
}

function UsageTile({
  icon: Icon,
  title,
  value,
  href,
  action,
  children,
}: {
  icon: LucideIcon
  title: string
  value: string
  href: string
  action: string
  children?: React.ReactNode
}) {
  return (
    <div className="bg-card shadow-soft rounded-xl border px-4 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-muted-foreground truncate text-sm">{title}</p>
        <Icon className="text-muted-foreground size-4 shrink-0" aria-hidden />
      </div>
      <p className="mt-1.5 text-2xl leading-8 font-semibold tracking-tight tabular-nums">{value}</p>
      {children}
      <Link
        href={href}
        className="text-brand mt-2 inline-flex items-center gap-1 text-xs font-medium hover:underline"
      >
        {action} <ArrowRight className="size-3" aria-hidden />
      </Link>
    </div>
  )
}

/** Quick links row. Team + audit log are client-administrator only, as in Laravel. */
export async function QuickLinks({ isClientAdministrator }: { isClientAdministrator: boolean }) {
  const { t } = await getT()
  const links: { labelKey: string; href: string; icon: LucideIcon; show: boolean }[] = [
    { labelKey: "client.billing_plans", href: "/app/pricing", icon: CreditCard, show: true },
    { labelKey: "nav.team", href: "/app/team", icon: Users, show: isClientAdministrator },
    { labelKey: "client.audit_log", href: "/app/audit-log", icon: FileText, show: isClientAdministrator },
    { labelKey: "nav.settings", href: "/app/settings", icon: Settings, show: true },
    { labelKey: "nav.profile", href: "/app/profile", icon: User, show: true },
  ]

  return (
    <nav aria-label={t("client.quick_links")} className="bg-card shadow-soft rounded-xl border p-2">
      <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-5">
        {links
          .filter((link) => link.show)
          .map(({ labelKey, href, icon: Icon }) => (
            <li key={href}>
              <Link
                href={href}
                className="hover:bg-muted/50 focus-visible:ring-ring group flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2"
              >
                <Icon
                  className="text-muted-foreground group-hover:text-brand size-4 shrink-0 transition-colors"
                  aria-hidden
                />
                <span className="truncate">{t(labelKey)}</span>
              </Link>
            </li>
          ))}
      </ul>
    </nav>
  )
}

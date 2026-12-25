"use client"

import { useEffect } from "react"
import { ExternalLink } from "lucide-react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar"
import { Separator } from "@/components/ui/separator"
import { AppSidebar } from "./app-sidebar"
import { ThemeToggle } from "./theme-toggle"
import { UserMenu } from "./user-menu"
import { LocaleSwitcher } from "./locale-switcher"
import { AppSearch } from "./app-search"
import { NotificationBell } from "./notification-bell"
import { WorkspaceSwitcher, type ShellWorkspace } from "./workspace-switcher"
import { OnboardingPill } from "./onboarding-pill"
import { TimezoneProvider } from "./timezone-provider"
import { DemoBanner, useDemoMode } from "./demo-mode"
import { OneSignalInit } from "@/components/notifications/onesignal-init"
import { configureRealtime, type RealtimeClientConfig } from "@/hooks/use-pusher"
import type { OnboardingSummary } from "@/components/onboarding/steps"
import { clientNav, adminNav, filterNavByPermissions } from "@/config/nav"
import { cn } from "@/lib/utils"

export function DashboardShell({
  area,
  user,
  brandName,
  brandLogoUrl,
  brandIconUrl,
  className,
  unreadNotifications = 0,
  topbarExtra,
  visitWebsite = false,
  permissions,
  banner,
  userId,
  timezone,
  realtime,
  workspaces,
  currentWorkspace,
  onboarding,
  onesignalAppId,
  allowLocalhost,
  children,
}: {
  area: "app" | "admin"
  user: { name: string; email: string; avatarUrl?: string | null }
  brandName: string
  /** Uploaded logo (Admin → Settings); replaces the mark + wordmark when set. */
  brandLogoUrl?: string | null
  /** Uploaded favicon; stands in for the logo on the collapsed icon rail. */
  brandIconUrl?: string | null
  /** Surface class for the area, e.g. `admin-surface`. */
  className?: string
  /** Drives the topbar bell badge. Zero hides it. */
  unreadNotifications?: number
  /** Area-specific control placed first in the topbar, e.g. the admin palette. */
  topbarExtra?: React.ReactNode
  /** Shows the topbar link out to the public site — Topbar.jsx gates it on the
   * landing page being publicly visible. */
  visitWebsite?: boolean
  /** Admin RBAC keys (`"*"` = super admin); filters the admin sidebar. */
  permissions?: readonly string[]
  /** Full-width notice above the topbar, e.g. the impersonation bar. */
  banner?: React.ReactNode
  /** Client user id — subscribes the bell to `private-user.{id}`. */
  userId?: number
  /** users.timezone; drives every formatInTz() in client components. */
  timezone?: string | null
  /** Admin-configured Pusher client config (HandleInertiaRequests `pusher`). */
  realtime?: RealtimeClientConfig | null
  /** Workspace switcher data (Topbar.jsx `workspaces` / `currentWorkspace`). */
  workspaces?: ShellWorkspace[]
  currentWorkspace?: ShellWorkspace | null
  /** Onboarding progress pill (Topbar.jsx `onboardingSummary`). */
  onboarding?: OnboardingSummary | null
  /** OneSignal app id when the admin configured it. */
  onesignalAppId?: string | null
  allowLocalhost?: boolean
  children: React.ReactNode
}) {
  // Hand the runtime realtime config to the shared Pusher client (echo.js).
  useEffect(() => configureRealtime(realtime), [realtime])

  // The demo notice is fixed to the bottom of the viewport, so the page needs
  // padding under it or the last row hides behind it (ClientLayout.jsx pb-16).
  const demoMode = useDemoMode()

  const groups =
    area === "admin"
      ? permissions
        ? filterNavByPermissions(adminNav, permissions)
        : adminNav
      : clientNav

  // `ink-sidebar` only declares custom properties, and nothing outside
  // components/ui/sidebar.tsx reads a `--sidebar-*` token, so scoping it to the
  // whole provider is both safe and the only place every sidebar rendering path
  // — desktop, collapsed rail and the mobile sheet — inherits from.
  return (
    <TimezoneProvider timezone={timezone}>
      <SidebarProvider className={cn("ink-sidebar", className)}>
        <AppSidebar
          groups={groups}
          area={area}
          brandName={brandName}
          brandLogoUrl={brandLogoUrl}
          brandIconUrl={brandIconUrl}
        />
        <SidebarInset>
          {banner}
          {/* Matched to the sidebar header height so the brand lockup and the bar
           * beside it sit on one line across the fold. */}
          <header className="bg-background/70 supports-[backdrop-filter]:bg-background/60 sticky top-0 z-10 flex h-16 shrink-0 items-center gap-2 border-b px-4 backdrop-blur-xl sm:px-6">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mr-2 h-4" />
            {area === "app" && <OnboardingPill summary={onboarding} />}
            <div className="flex-1" />
            {visitWebsite && <VisitWebsiteLink />}
            {topbarExtra}
            {area === "app" && <AppSearch />}
            {area === "app" && userId ? (
              <NotificationBell userId={userId} initialUnread={unreadNotifications} />
            ) : null}
            {area === "app" && (
              <WorkspaceSwitcher current={currentWorkspace ?? null} workspaces={workspaces ?? []} />
            )}
            <LocaleSwitcher />
            <ThemeToggle />
            <Separator orientation="vertical" className="mx-1 h-4" />
            <UserMenu name={user.name} email={user.email} avatarUrl={user.avatarUrl} area={area} />
          </header>
          <main className={cn("flex-1 p-4 md:p-6", demoMode && "pb-16")}>{children}</main>
        </SidebarInset>
      </SidebarProvider>
      <DemoBanner />
      {area === "app" && userId && onesignalAppId ? (
        <OneSignalInit appId={onesignalAppId} userId={userId} allowLocalhost={allowLocalhost} />
      ) : null}
    </TimezoneProvider>
  )
}

/** Topbar link out to the public landing page — Topbar.jsx:203-216. */
function VisitWebsiteLink() {
  const { t } = useTranslation()
  const label = t("topbar.visit_website")
  return (
    <Button variant="ghost" size="sm" asChild>
      <a href="/" target="_blank" rel="noopener noreferrer" aria-label={label} title={label}>
        <ExternalLink className="h-4 w-4 shrink-0" />
        <span className="hidden sm:inline">{label}</span>
      </a>
    </Button>
  )
}

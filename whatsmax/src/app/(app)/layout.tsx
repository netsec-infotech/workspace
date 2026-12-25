import { getSession, requireUserPage } from "@/lib/session"
import { DashboardShell } from "@/components/layouts/dashboard-shell"
import { prisma } from "@/lib/db"
import { getBranding } from "@/lib/branding"
import { markerMatchesSession, readImpersonationCookie } from "@/lib/impersonation"
import { ImpersonationBanner } from "@/components/layouts/impersonation-banner"
import { ThemeSync } from "@/components/layouts/theme-sync"
import { getWorkspaceId } from "@/lib/tenancy"
import { getRealtimeClientConfig } from "@/lib/pusher"
import { oneSignalPublicConfig } from "@/lib/onesignal"
import { getOnboardingProgress } from "@/modules/shared/services/onboarding"
import { listAccessibleWorkspaces } from "@/modules/shared/services/workspaces"
import { publicUrl } from "@/lib/storage-manager"

const NOTIFIABLE_TYPE = "App\\Models\\User"

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUserPage()
  const unreadNotifications = await prisma.notification.count({
    where: { notifiable_type: NOTIFIABLE_TYPE, notifiable_id: user.id, read_at: null },
  })
  // Admin impersonation bar (ClientLayout.jsx `impersonation.active`). The marker
  // only counts for the exact session the admin's one-time token created.
  const branding = await getBranding()
  const session = await getSession()
  const marker = await readImpersonationCookie()
  const impersonation =
    session?.user && markerMatchesSession(marker, session.user) ? marker : null

  // Shared topbar props (HandleInertiaRequests: workspaces, currentWorkspace,
  // onboardingSummary, pusher, onesignal, timezone).
  const workspaceId = await getWorkspaceId()
  const [workspaces, realtime, onesignal, onboarding] = await Promise.all([
    listAccessibleWorkspaces(user.id),
    getRealtimeClientConfig(),
    oneSignalPublicConfig(),
    getOnboardingProgress(user, workspaceId).catch(() => null),
  ])
  const currentWorkspace = workspaces.find((w) => w.id === workspaceId) ?? null
  // Topbar avatar: stored keys resolve on the active backend, social-login
  // avatars are already absolute URLs.
  const avatarUrl = user.avatar
    ? user.avatar.startsWith("http")
      ? user.avatar
      : await publicUrl(user.avatar)
    : null
  return (
    <DashboardShell
      area="app"
      banner={impersonation ? <ImpersonationBanner clientName={impersonation.client_name} /> : undefined}
      brandName={branding.appName}
      brandLogoUrl={branding.logoUrl}
      brandIconUrl={branding.faviconUrl}
      user={{ name: user.name, email: user.email, avatarUrl }}
      unreadNotifications={unreadNotifications}
      userId={user.id}
      timezone={user.timezone}
      realtime={realtime}
      workspaces={workspaces.map((w) => ({ id: w.id, name: w.name }))}
      currentWorkspace={currentWorkspace ? { id: currentWorkspace.id, name: currentWorkspace.name } : null}
      onboarding={
        onboarding
          ? {
              done: onboarding.done,
              total: onboarding.total,
              percent: onboarding.percent,
              is_complete: onboarding.is_complete,
            }
          : null
      }
      onesignalAppId={onesignal.enabled ? onesignal.app_id : null}
      allowLocalhost={process.env.NODE_ENV !== "production"}
    >
      {/* users.theme follows the account across devices (ThemeController). */}
      <ThemeSync theme={user.theme} />
      {children}
    </DashboardShell>
  )
}

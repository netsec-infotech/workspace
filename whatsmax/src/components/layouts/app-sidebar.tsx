"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTranslation } from "react-i18next"
import { ChevronDown } from "lucide-react"
import { BrandMark } from "@/components/brand/brand-mark"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar"
import type { NavGroup } from "@/config/nav"

function pathMatches(pathname: string, target: string): boolean {
  if (target === "/app" || target === "/admin") return pathname === target
  return pathname === target || pathname.startsWith(target + "/")
}

/* Which row is highlighted. Targets are prefixes, so a nested page matches its
 * own row and every ancestor row too -- /app/inbox/setup lit both Inbox and
 * Channel Setup. The longest matching target wins, which is the deepest row
 * the path belongs to, and it is resolved across all groups at once so the
 * winner is the same row wherever the two candidates happen to live. */
function activeHref(groups: NavGroup[], pathname: string): string | null {
  let best: string | null = null
  let bestLen = -1
  for (const group of groups) {
    for (const item of group.items) {
      const target = item.match ?? item.href
      if (pathMatches(pathname, target) && target.length > bestLen) {
        best = item.href
        bestLen = target.length
      }
    }
  }
  return best
}

/* Icon tint. A fifteen-group nav is scanned by shape and colour long before it
 * is read, so the icons carry a hue instead of all sitting at one muted grey.
 * The cycle is four hue-bearing steps of the palette's own green-cyan ramp --
 * the source mint, mint at 84%, teal at 58% and teal at 46% -- picked because
 * all four clear 8:1 on the ink panel (#10272A): 10.7, 12.8, 10.1 and 8.0.
 * Every step carries the brand hue; the neutral steps (#F4F4F4, #C4C4C4) are
 * deliberately not in the cycle, because an icon landing on one read as
 * uncoloured beside its neighbours. No hue outside /.branding is introduced,
 * so this stays a tint of the brand rather than a second scheme. */
const ICON_TINTS = ["#6DECB9", "#B7F6DC", "#3EE5EA", "#17CED4"]

function iconTint(key: string): string {
  let h = 0
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0
  return ICON_TINTS[h % ICON_TINTS.length]
}

function NavGroupBlock({
  group,
  label,
  active: activeItemHref,
  openKey,
  onToggle,
  groupKey,
  forceOpen,
}: {
  group: NavGroup
  label: (x: { labelKey?: string; label?: string }) => string
  active: string | null
  openKey: string | null
  onToggle: (groupKey: string) => void
  groupKey: string
  forceOpen: boolean
}) {
  const hasActiveChild = group.items.some((i) => i.href === activeItemHref)
  const collapsible = !group.alwaysOpen && !forceOpen
  const open = !collapsible || hasActiveChild || openKey === groupKey
  const GroupIcon = group.icon

  const header = (
    <>
      <span className="flex min-w-0 flex-1 items-center gap-2">
        {GroupIcon && (
          <GroupIcon
            className="size-3.5 shrink-0"
            style={{ color: iconTint(groupKey) }}
          />
        )}
        <span className="truncate">{label(group)}</span>
      </span>
      {collapsible && (
        <ChevronDown
          className={`size-3.5 shrink-0 opacity-60 transition-transform duration-200 ${
            open ? "rotate-0" : "-rotate-90"
          }`}
        />
      )}
    </>
  )

  const headerClass =
    "text-sidebar-muted hover:text-sidebar-foreground flex w-full items-center justify-between gap-2 px-2 py-2 text-[11px] font-semibold tracking-wider uppercase transition-colors select-none group-data-[collapsible=icon]:hidden"

  return (
    <SidebarGroup className="py-0.5">
      {collapsible ? (
        <button
          type="button"
          // A group holding the current page stays pinned open: collapsing it
          // would hide the row that says where you are.
          onClick={() => !hasActiveChild && onToggle(groupKey)}
          className={`${headerClass} cursor-pointer text-left`}
          aria-expanded={open}
        >
          {header}
        </button>
      ) : (
        <div className={headerClass}>{header}</div>
      )}

      {open && (
        <SidebarMenu className="gap-0.5">
          {group.items.map((item) => {
            const active = item.href === activeItemHref
            return (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton
                  asChild
                  isActive={active}
                  tooltip={label(item)}
                  className={
                    active
                      ? "bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary hover:text-sidebar-primary-foreground active:bg-sidebar-primary active:text-sidebar-primary-foreground data-[active=true]:bg-sidebar-primary data-[active=true]:text-sidebar-primary-foreground font-semibold"
                      : "text-sidebar-foreground/80"
                  }
                >
                  <Link href={item.href} target={item.external ? "_blank" : undefined}>
                    <item.icon
                      style={active ? undefined : { color: iconTint(item.href) }}
                    />
                    <span>{label(item)}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )
          })}
        </SidebarMenu>
      )}
    </SidebarGroup>
  )
}

export function AppSidebar({
  groups,
  area,
  brandName,
  brandLogoUrl,
  brandIconUrl,
}: {
  groups: NavGroup[]
  area: "app" | "admin"
  brandName: string
  /** Uploaded logo (Admin → Settings → General); replaces mark + wordmark. */
  brandLogoUrl?: string | null
  /** Uploaded favicon; shown on the collapsed icon rail, where a wide logo cannot fit. */
  brandIconUrl?: string | null
}) {
  const pathname = usePathname()
  const { t } = useTranslation()
  const { state } = useSidebar()
  const label = (x: { labelKey?: string; label?: string }) =>
    x.labelKey ? t(x.labelKey) : (x.label ?? "")

  // Only one manually-opened group at a time, and the choice is stamped with
  // the path it was made on so it expires on navigation — otherwise the nav
  // accumulates open sections behind you. Stamping beats resetting in an
  // effect: no second render, and no frame where the stale group is still open.
  const [opened, setOpened] = React.useState<{ path: string; key: string | null }>({
    path: pathname,
    key: null,
  })
  const active = React.useMemo(() => activeHref(groups, pathname), [groups, pathname])

  const openKey = opened.path === pathname ? opened.key : null
  const toggleGroup = (groupKey: string) =>
    setOpened({ path: pathname, key: openKey === groupKey ? null : groupKey })

  // The ink palette is declared on the provider in dashboard-shell.tsx, not
  // here: `Sidebar` drops its className on mobile and applies it below the
  // outer wrapper on desktop, so a class set here would miss both.
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-sidebar-border h-16 justify-center border-b">
        <Link
          href={area === "admin" ? "/admin" : "/app"}
          className="flex items-center gap-2 px-2"
        >
          {brandLogoUrl ? (
            <>
              {/* Storage backends vary, so next/image's loader cannot cover them. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={brandLogoUrl}
                alt={brandName}
                className="h-8 w-auto max-w-[150px] object-contain group-data-[collapsible=icon]:hidden"
              />
              {brandIconUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={brandIconUrl}
                  alt=""
                  className="hidden size-8 shrink-0 object-contain group-data-[collapsible=icon]:block"
                />
              ) : (
                <BrandMark className="hidden size-8 shrink-0 group-data-[collapsible=icon]:block" />
              )}
              {area === "admin" && (
                <span className="text-sidebar-muted text-xs group-data-[collapsible=icon]:hidden">
                  Admin
                </span>
              )}
            </>
          ) : (
            <>
              <BrandMark className="size-8 shrink-0" />
              <span className="truncate font-semibold group-data-[collapsible=icon]:hidden">
                {brandName}
                {area === "admin" && (
                  <span className="text-sidebar-muted ml-1 text-xs">Admin</span>
                )}
              </span>
            </>
          )}
        </Link>
      </SidebarHeader>

      <SidebarContent className="nav-fade px-2">
        {groups.map((group, gi) => (
          <NavGroupBlock
            key={`${group.labelKey ?? group.label}-${gi}`}
            groupKey={`g-${gi}`}
            group={group}
            label={label}
            active={active}
            openKey={openKey}
            onToggle={toggleGroup}
            // Collapsed to the icon rail there is no header to click, so every
            // group renders flat or its items would be unreachable.
            forceOpen={state === "collapsed"}
          />
        ))}
      </SidebarContent>

      <SidebarRail />
    </Sidebar>
  )
}

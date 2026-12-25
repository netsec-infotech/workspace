"use client"

import { useEffect } from "react"
import { cn } from "@/lib/utils"
import { configureRealtime, type RealtimeClientConfig } from "@/hooks/use-pusher"
import { InboxSidebar } from "./inbox-sidebar"
import type { SidebarLabel, SidebarAccount } from "./filter-sidebar"

export function InboxFrame({
  workspaceId,
  activeUuid,
  labels,
  channelAccounts,
  realtime,
  children,
}: {
  /** Admin-saved Pusher key/cluster/enabled, resolved server-side by the page. */
  realtime?: RealtimeClientConfig | null
  workspaceId: number
  activeUuid?: string
  labels: SidebarLabel[]
  channelAccounts: SidebarAccount[]
  children?: React.ReactNode
}) {
  // Hand the runtime config to the shared Pusher client (echo.js equivalent).
  useEffect(() => configureRealtime(realtime), [realtime])

  return (
    <div className="-m-4 flex h-[calc(100vh-3.5rem)] overflow-hidden md:-m-6">
      {/* Sidebar (filter + conversation list); hidden on mobile when a conversation is open */}
      <div className={cn("shrink-0", activeUuid ? "hidden md:flex" : "flex")}>
        <InboxSidebar
          workspaceId={workspaceId}
          activeUuid={activeUuid}
          labels={labels}
          channelAccounts={channelAccounts}
        />
      </div>
      {/* Main pane */}
      <main className={cn("min-w-0 flex-1", activeUuid ? "flex" : "hidden md:flex")}>{children}</main>
    </div>
  )
}

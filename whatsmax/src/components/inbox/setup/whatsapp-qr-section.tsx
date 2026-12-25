"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  AlertTriangle,
  Loader2,
  MoreHorizontal,
  Power,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Unlink,
  Wifi,
  WifiOff,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ChannelBrandIcon } from "@/components/inbox/channel-icon"
import { cn } from "@/lib/utils"
import { WhatsappQrConnectDialog } from "./whatsapp-qr-connect-dialog"
import type { QrAccountView, QrSessionStatus } from "./whatsapp-qr-types"

/** Status pill copy. Distinguishes "the number is down" from "nothing is running". */
const STATUS_COPY: Record<QrSessionStatus, { label: string; tone: string }> = {
  open: { label: "Connected", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300" },
  connecting: { label: "Connecting…", tone: "bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300" },
  qr_pending: { label: "Waiting for scan", tone: "bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300" },
  pairing_pending: { label: "Waiting for code", tone: "bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300" },
  closed: { label: "Disconnected", tone: "bg-muted text-muted-foreground" },
  logged_out: { label: "Unlinked", tone: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300" },
  banned: { label: "Blocked by WhatsApp", tone: "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300" },
  error: { label: "Error", tone: "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300" },
}

export function WhatsappQrSection({
  accounts,
  workspaceId,
}: {
  accounts: QrAccountView[]
  workspaceId: number
}) {
  const router = useRouter()
  const [connectFor, setConnectFor] = useState<number | null | undefined>(undefined)
  const [busyId, setBusyId] = useState<number | null>(null)

  async function act(id: number, action: "start" | "stop" | "restart" | "logout") {
    setBusyId(id)
    try {
      const res = await fetch(`/api/app/whatsapp-qr/accounts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || data?.message || "That did not work.")
      toast.success(
        action === "logout" ? "Number unlinked." : action === "stop" ? "Disconnected." : "Reconnecting…"
      )
      router.refresh()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  async function remove(id: number) {
    setBusyId(id)
    try {
      const res = await fetch(`/api/app/whatsapp-qr/accounts/${id}`, { method: "DELETE" })
      if (!res.ok && res.status !== 204) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data?.error || data?.message || "Could not delete the connection.")
      }
      toast.success("Connection removed.")
      router.refresh()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center gap-3 space-y-0">
        <div className="bg-background rounded-md border p-2 shadow-sm">
          <ChannelBrandIcon channel="whatsapp_qr" className="h-4 w-4" />
        </div>
        <CardTitle className="text-sm">WhatsApp QR</CardTitle>
        <span className="ml-auto rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
          Unofficial
        </span>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Links an existing WhatsApp account as a companion device. Not supported by Meta, and the
            number can be banned — use the official Cloud API channel where you can.
          </span>
        </div>

        {accounts.length === 0 ? (
          <div className="py-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 opacity-60 dark:bg-emerald-900/30">
              <ChannelBrandIcon channel="whatsapp_qr" className="h-6 w-6" />
            </div>
            <p className="text-muted-foreground mb-3 text-sm">No numbers linked yet.</p>
            <Button size="sm" variant="outline" onClick={() => setConnectFor(null)}>
              Link a number
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            {accounts.map((account) => {
              const session = account.session
              const status = (session?.status ?? "closed") as QrSessionStatus
              const copy = STATUS_COPY[status] ?? STATUS_COPY.closed
              const busy = busyId === account.id
              // A live session on a dead gateway is stale, not connected.
              const staleGateway = status === "open" && session && !session.gateway_alive

              return (
                <div
                  key={account.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-border p-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{account.display_name}</span>
                      <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium", copy.tone)}>
                        {copy.label}
                      </span>
                      {staleGateway && (
                        <span className="flex items-center gap-1 rounded bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700 dark:bg-red-900/30 dark:text-red-300">
                          <WifiOff className="h-3 w-3" /> Gateway offline
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-muted-foreground">
                      {session?.phone_e164 ?? "Not linked"}
                      {session?.push_name ? ` · ${session.push_name}` : ""}
                      {session?.platform ? ` · ${session.platform}` : ""}
                    </p>

                    {session?.last_error && (
                      <p className="flex items-start gap-1 text-xs text-red-600 dark:text-red-400">
                        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                        {session.last_error}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {busy && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                    {status !== "open" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setConnectFor(account.id)}
                        disabled={busy || status === "banned"}
                      >
                        <Wifi className="mr-1.5 h-3.5 w-3.5" />
                        {status === "logged_out" ? "Relink" : "Connect"}
                      </Button>
                    )}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button size="icon" variant="ghost" disabled={busy}>
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => act(account.id, "restart")}>
                          <RefreshCw className="mr-2 h-4 w-4" /> Reconnect
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => act(account.id, "stop")}>
                          <Power className="mr-2 h-4 w-4" /> Disconnect
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => act(account.id, "logout")}>
                          <Unlink className="mr-2 h-4 w-4" /> Unlink from phone
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-red-600 dark:text-red-400"
                          onClick={() => remove(account.id)}
                        >
                          <Trash2 className="mr-2 h-4 w-4" /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              )
            })}
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              onClick={() => setConnectFor(null)}
            >
              Link another number
            </Button>
          </div>
        )}
      </CardContent>

      {connectFor !== undefined && (
        <WhatsappQrConnectDialog
          open
          onOpenChange={(open) => !open && setConnectFor(undefined)}
          workspaceId={workspaceId}
          accountId={connectFor ?? undefined}
        />
      )}
    </Card>
  )
}

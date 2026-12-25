"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import QRCode from "qrcode"
import { AlertTriangle, Loader2, RefreshCw, ShieldAlert, Smartphone } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { CHANNELS, EVENTS } from "@/lib/pusher.client"
import { usePusherChannel, useRealtimeEnabled } from "@/hooks/use-pusher"
import type { QrConnectState } from "./whatsapp-qr-types"

/**
 * Link a WhatsApp number by QR scan or pairing code.
 *
 * Realtime is optional in this app, so the dialog POLLS `/state` as its source
 * of truth and treats the Pusher events purely as a latency optimisation. If
 * Pusher is unconfigured the flow still works, just a second or two slower.
 */

type Step = "consent" | "link" | "connected"
type Tab = "qr" | "code"

const POLL_MS = 2000

export function WhatsappQrConnectDialog({
  open,
  onOpenChange,
  workspaceId,
  accountId: initialAccountId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceId: number
  /** Set when relinking an existing account; omitted when creating a new one. */
  accountId?: number
}) {
  const router = useRouter()
  const realtimeOn = useRealtimeEnabled()

  const [step, setStep] = useState<Step>(initialAccountId ? "link" : "consent")
  const [tab, setTab] = useState<Tab>("qr")
  const [accountId, setAccountId] = useState<number | null>(initialAccountId ?? null)
  const [displayName, setDisplayName] = useState("")
  const [consented, setConsented] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null)
  const [attempts, setAttempts] = useState(0)
  const [maxAttempts, setMaxAttempts] = useState(5)
  const [pairingPhone, setPairingPhone] = useState("")
  const [pairingCode, setPairingCode] = useState<string | null>(null)
  const [gatewayAlive, setGatewayAlive] = useState(true)

  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null)
  /** Account whose socket this dialog instance already asked to start. */
  const startedRef = useRef<number | null>(null)

  /** Render the raw QR string client-side; the server never sends an image. */
  const renderQr = useCallback(async (raw: string | null) => {
    if (!raw) {
      setQrDataUrl(null)
      return
    }
    try {
      setQrDataUrl(
        await QRCode.toDataURL(raw, { width: 280, margin: 1, errorCorrectionLevel: "L" })
      )
    } catch {
      setQrDataUrl(null)
    }
  }, [])

  const applyState = useCallback(
    (state: QrConnectState) => {
      setAttempts(state.qr_attempts)
      setMaxAttempts(state.qr_max_attempts)
      setGatewayAlive(state.gateway_alive)
      setPairingCode(state.pairing_code)

      if (state.qr_expires_at) {
        const ms = new Date(state.qr_expires_at).getTime() - Date.now()
        setSecondsLeft(ms > 0 ? Math.ceil(ms / 1000) : 0)
      } else {
        setSecondsLeft(null)
      }

      void renderQr(state.qr)

      if (state.status === "open") {
        setStep("connected")
        router.refresh()
      } else if (state.status === "banned" || state.status === "logged_out") {
        setError(state.last_error || "WhatsApp rejected this number.")
      }
    },
    [renderQr, router]
  )

  const fetchState = useCallback(
    async (id: number) => {
      try {
        const res = await fetch(`/api/app/whatsapp-qr/accounts/${id}/state`)
        if (!res.ok) return
        applyState((await res.json()) as QrConnectState)
      } catch {
        // Transient; the next poll will pick it up.
      }
    },
    [applyState]
  )

  // Poll while linking. This is the source of truth, not the websocket.
  useEffect(() => {
    if (!open || step !== "link" || !accountId) return

    // Deferred rather than called inline: a synchronous setState inside an
    // effect body causes cascading renders.
    const kickoff = setTimeout(() => {
      // Reopening an existing account has no preceding create step, so the
      // socket has to be started here or the dialog spins forever.
      if (startedRef.current !== accountId) {
        startedRef.current = accountId
        void startConnect(accountId)
      } else {
        void fetchState(accountId)
      }
    }, 0)

    pollTimer.current = setInterval(() => void fetchState(accountId), POLL_MS)
    return () => {
      clearTimeout(kickoff)
      if (pollTimer.current) clearInterval(pollTimer.current)
      pollTimer.current = null
    }
    // startConnect is stable for the life of this dialog instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step, accountId, fetchState])

  // Countdown for the QR rotation ring.
  const counting = secondsLeft != null
  useEffect(() => {
    if (!counting) return
    const t = setInterval(() => setSecondsLeft((s) => (s == null ? null : Math.max(0, s - 1))), 1000)
    return () => clearInterval(t)
  }, [counting])

  usePusherChannel(realtimeOn ? CHANNELS.workspace(workspaceId) : null, {
    // The hook hands handlers `unknown`; these payloads come off the wire, so
    // they are narrowed here rather than trusted.
    [EVENTS.whatsappQrQr]: (data: unknown) => {
      const payload = data as { channel_account_id?: number; qr?: string; expires_at?: string; attempt?: number }
      if (payload?.channel_account_id !== accountId) return
      setAttempts(Number(payload.attempt) || 0)
      const ms = payload.expires_at ? new Date(payload.expires_at).getTime() - Date.now() : 0
      setSecondsLeft(ms > 0 ? Math.ceil(ms / 1000) : 0)
      void renderQr(payload.qr ?? null)
    },
    [EVENTS.whatsappQrStatus]: (data: unknown) => {
      const payload = data as { channel_account_id?: number; status?: string; reason?: string }
      if (payload?.channel_account_id !== accountId) return
      if (payload.status === "open") {
        setStep("connected")
        router.refresh()
      }
      if (payload.status === "banned" || payload.status === "logged_out") {
        setError(
          payload.reason === "forbidden"
            ? "WhatsApp blocked this number."
            : "The number was unlinked before the connection completed."
        )
      }
    },
  })

  async function createAccount() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch("/api/app/whatsapp-qr/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ display_name: displayName.trim(), consented: true }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || data?.message || "Could not create the account.")
      setAccountId(data.id as number)
      setStep("link")
      await startConnect(data.id as number)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function startConnect(id: number) {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/app/whatsapp-qr/accounts/${id}/connect`, { method: "POST" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || data?.message || "Could not start the connection.")
      await fetchState(id)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function requestPairingCode() {
    if (!accountId) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/app/whatsapp-qr/accounts/${accountId}/pairing-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: pairingPhone.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || data?.message || "Could not get a pairing code.")
      setPairingCode(data.code as string)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const exhausted = attempts >= maxAttempts && !qrDataUrl

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {step === "consent" && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-amber-600" />
                Link a WhatsApp number
              </DialogTitle>
              <DialogDescription>Read this before you continue.</DialogDescription>
            </DialogHeader>

            {/*
              Deliberately blunt and unavoidable. This is not a checkbox at the
              bottom of a form: the person clicking it is putting a real phone
              number at risk and needs to understand that before, not after.
            */}
            <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
              <p className="font-medium">This connects WhatsApp in an unofficial way.</p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  It links your WhatsApp as a <strong>companion device</strong>, the same way
                  WhatsApp Web does — using a protocol Meta does not support or endorse.
                </li>
                <li>
                  <strong>Your number can be banned.</strong> Use a number you can afford to lose,
                  not your main business line.
                </li>
                <li>
                  Do not message people who have not opted in. Bulk messaging strangers is the
                  fastest way to get blocked.
                </li>
                <li>
                  The phone must stay online and connected for messages to flow.
                </li>
              </ul>
              <p>
                For a supported, unrestricted channel, connect the official WhatsApp Business Cloud
                API instead.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="waqr-name">Name this connection</Label>
              <Input
                id="waqr-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Support line"
                maxLength={128}
              />
            </div>

            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={consented}
                onChange={(e) => setConsented(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-input"
              />
              <span>I understand the risks, including that this number may be banned.</span>
            </label>

            {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                onClick={createAccount}
                disabled={busy || !consented || displayName.trim().length === 0}
              >
                {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Continue
              </Button>
            </DialogFooter>
          </>
        )}

        {step === "link" && (
          <>
            <DialogHeader>
              <DialogTitle>Link your WhatsApp</DialogTitle>
              <DialogDescription>
                On your phone: WhatsApp → Settings → Linked devices → Link a device.
              </DialogDescription>
            </DialogHeader>

            {!gatewayAlive && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  The WhatsApp gateway process is not running, so nothing can be linked. Start it
                  with <code className="font-mono">node scripts/gateway</code>.
                </span>
              </div>
            )}

            <div className="flex gap-2 border-b border-border">
              <button
                type="button"
                onClick={() => setTab("qr")}
                className={cn(
                  "px-3 py-2 text-sm font-medium transition",
                  tab === "qr"
                    ? "border-b-2 border-primary text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Scan QR code
              </button>
              <button
                type="button"
                onClick={() => setTab("code")}
                className={cn(
                  "px-3 py-2 text-sm font-medium transition",
                  tab === "code"
                    ? "border-b-2 border-primary text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Use a pairing code
              </button>
            </div>

            {tab === "qr" ? (
              <div className="flex flex-col items-center gap-3 py-2">
                {qrDataUrl ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrDataUrl}
                      alt="WhatsApp linking QR code"
                      className="rounded-lg border border-border bg-white p-2"
                      width={280}
                      height={280}
                    />
                    <p className="text-xs text-muted-foreground">
                      {secondsLeft != null && secondsLeft > 0
                        ? `Refreshes in ${secondsLeft}s · code ${attempts} of ${maxAttempts}`
                        : "Refreshing…"}
                    </p>
                  </>
                ) : exhausted ? (
                  <div className="flex flex-col items-center gap-3 py-8 text-center">
                    <p className="text-sm text-muted-foreground">
                      The code expired before it was scanned.
                    </p>
                    <Button
                      variant="outline"
                      onClick={() => accountId && startConnect(accountId)}
                      disabled={busy}
                    >
                      <RefreshCw className="mr-1.5 h-4 w-4" />
                      Start over
                    </Button>
                  </div>
                ) : (
                  <div className="flex h-[280px] w-[280px] items-center justify-center rounded-lg border border-dashed border-border">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3 py-2">
                <div className="space-y-2">
                  <Label htmlFor="waqr-phone">Your WhatsApp number</Label>
                  <Input
                    id="waqr-phone"
                    value={pairingPhone}
                    onChange={(e) => setPairingPhone(e.target.value)}
                    placeholder="+8801700000000"
                    inputMode="tel"
                  />
                  <p className="text-xs text-muted-foreground">
                    Include the country code. On your phone, choose “Link with phone number
                    instead”.
                  </p>
                </div>
                {pairingCode ? (
                  <div className="rounded-lg border border-border bg-muted/40 p-4 text-center">
                    <p className="font-mono text-2xl tracking-[0.3em]">
                      {pairingCode.slice(0, 4)}-{pairingCode.slice(4)}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Enter this code on your phone.
                    </p>
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={requestPairingCode}
                    disabled={busy || pairingPhone.trim().length < 7}
                  >
                    {busy ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : (
                      <Smartphone className="mr-1.5 h-4 w-4" />
                    )}
                    Get a pairing code
                  </Button>
                )}
              </div>
            )}

            {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            </DialogFooter>
          </>
        )}

        {step === "connected" && (
          <>
            <DialogHeader>
              <DialogTitle>WhatsApp connected</DialogTitle>
              <DialogDescription>
                This number is linked and will start receiving messages.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                onClick={() => {
                  onOpenChange(false)
                  toast.success("WhatsApp number linked.")
                  router.refresh()
                }}
              >
                Done
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
